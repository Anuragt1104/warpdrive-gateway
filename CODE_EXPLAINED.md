# WarpDrive Gateway Code Walkthrough

This document explains the WarpDrive Gateway codebase in detail. Each file and component is explained in simple terms with examples.

## Table of Contents

- [Project Structure](#project-structure)
- [Core Files Explained](#core-files-explained)
- [Key Patterns](#key-patterns)
- [Code Examples](#code-examples)

## Project Structure

```
warpdrive-gateway/
├── src/
│   ├── app/                     # Next.js application
│   │   ├── api/
│   │   │   └── gateway/
│   │   │       └── route.ts    # Gateway API endpoint
│   │   ├── page.tsx            # Main dashboard UI
│   │   ├── layout.tsx          # App layout wrapper
│   │   └── globals.css         # Global styles
│   ├── lib/                     # Core library code
│   │   ├── gateway/            # Gateway integration
│   │   │   ├── client.ts       # Gateway API client
│   │   │   ├── service.ts      # Business logic
│   │   │   ├── types.ts        # TypeScript definitions
│   │   │   └── errors.ts       # Error classes
│   │   ├── observability/      # Metrics tracking
│   │   │   └── metrics.ts      # Metrics store
│   │   └── utils/              # Utilities
│   │       └── random.ts       # Random ID generation
│   └── config/                 # Configuration
│       ├── env.ts              # Server environment
│       └── public-env.ts       # Public environment
├── package.json                # Dependencies and scripts
├── tsconfig.json              # TypeScript configuration
└── vitest.config.ts           # Test configuration
```

## Core Files Explained

### Frontend: Main Dashboard (src/app/page.tsx)

This is the main user interface. It's a single large React component that manages all the UI state and user interactions.

**What it does**: Provides three main sections:
1. Build transactions with configurable options
2. Send transactions through Gateway
3. Display live metrics and logs

**Key parts**:

**Forms with Validation**

The dashboard uses React Hook Form for managing form state. Each form has a Zod schema for validation:

```typescript
const buildFormSchema = z.object({
  transaction: z.string().min(1, "Provide a base64 serialized transaction"),
  cuPriceRange: z.enum(["low", "medium", "high"]).optional(),
  jitoTipRange: z.enum(["low", "medium", "high", "max"]).optional(),
  skipSimulation: z.boolean().default(false),
  skipPriorityFee: z.boolean().default(false),
});
```

This means when a user tries to submit an empty transaction, the validation catches it and shows an error message. The `z.enum()` ensures only valid priority levels are accepted.

**State Management**

The component uses React's `useState` to track:
- `buildResult`: Stores the result of building a transaction
- `sendResult`: Stores the result of sending a transaction
- `logs`: Array of log messages for the execution log
- `isBuilding` / `isSending`: Boolean flags to show loading states
- `buildError` / `sendError`: Store error messages

This simple state management works well because the component handles all its own state locally. No need for Redux or other complex state management.

**Real-time Metrics**

The dashboard uses SWR (stale-while-revalidate) to fetch metrics:

```typescript
const { data: metricsData, error: metricsError } = useSWR(
  'gateway-metrics',
  () => gatewayRequest<GatewayMetricsResponse>({ action: 'metrics' }),
  { refreshInterval: 4000 }
);
```

SWR handles:
- Automatic fetching every 4 seconds
- Caching to avoid redundant requests
- Showing stale data while fetching new data
- Error handling

**Gateway Request Function**

This helper function makes all API calls:

```typescript
async function gatewayRequest<T>(body: unknown) {
  const response = await fetch('/api/gateway', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    throw new Error(await response.text() || 'Gateway request failed');
  }

  return await response.json() as T;
}
```

The `<T>` is TypeScript generics—it allows the function to return different types depending on what you ask for. For example, `gatewayRequest<{ signature: string }>` tells TypeScript "this will return an object with a signature string".

**Build Handler**

When the user clicks "Build transaction":

```typescript
const handleBuild = buildForm.handleSubmit(async (values) => {
  try {
    setIsBuilding(true);
    setBuildError(null);
    appendLog(`Building transaction with priority ${values.cuPriceRange ?? '-'}`);

    const result = await gatewayRequest<{
      transaction: string;
      latestBlockhash: { blockhash: string; lastValidBlockHeight: string };
    }>({
      action: 'build',
      transaction: values.transaction,
      options: {
        skipSimulation: values.skipSimulation,
        skipPriorityFee: values.skipPriorityFee,
        cuPriceRange: values.cuPriceRange,
        jitoTipRange: values.jitoTipRange,
      },
    });

    setBuildResult(result);
    setSendResult(null);
    sendForm.reset({
      transaction: result.transaction,
      encoding: 'base64',
      startSlot: undefined,
    });
    appendLog('Gateway build successful. Ready to send.');
  } catch (error) {
    console.error(error);
    setBuildError(error instanceof Error ? error.message : String(error));
    appendLog('Failed to build transaction');
  } finally {
    setIsBuilding(false);
  }
});
```

The flow:
1. Trigger form validation via `handleSubmit`
2. Set loading state and clear errors
3. Append log entry for user visibility
4. Make API request with user's values
5. Store result and update send form
6. Handle errors if anything goes wrong
7. Always clear loading state in `finally` block

**Send Handler**

Similar to build, but simpler:

```typescript
const handleSend = sendForm.handleSubmit(async (values) => {
  try {
    setIsSending(true);
    setSendError(null);
    appendLog('Dispatching transaction via Sanctum Gateway');

    const result = await gatewayRequest<{
      result: string;
      deliveryMethod?: string;
    }>({
      action: 'send',
      transaction: values.transaction,
      options: {
        encoding: values.encoding,
        startSlot: values.startSlot,
      },
    });

    setSendResult(result);
    appendLog(`Gateway send submitted signature ${result.result}`);
  } catch (error) {
    console.error(error);
    setSendError(error instanceof Error ? error.message : String(error));
    appendLog('Failed to send transaction');
  } finally {
    setIsSending(false);
  }
});
```

**Build and Send Pipeline**

This combines both operations:

```typescript
const handleBuildAndSend = async () => {
  const values = buildForm.getValues();
  try {
    await buildForm.trigger();
    if (!buildForm.formState.isValid) {
      setBuildError('Fix validation errors before submitting');
      return;
    }

    setIsBuilding(true);
    setIsSending(true);
    setBuildError(null);
    setSendError(null);
    appendLog('Executing build & send pipeline');

    const result = await gatewayRequest<{
      signature: string;
      transaction: string;
      latestBlockhash: { blockhash: string; lastValidBlockHeight: string };
      deliveryMethod?: string;
    }>({
      action: 'buildAndSend',
      transaction: values.transaction,
      options: {
        buildOptions: {
          skipSimulation: values.skipSimulation,
          skipPriorityFee: values.skipPriorityFee,
          cuPriceRange: values.cuPriceRange,
          jitoTipRange: values.jitoTipRange,
        },
      },
    });

    // Store results...
  } catch (error) {
    // Handle error...
  } finally {
    setIsBuilding(false);
    setIsSending(false);
  }
};
```

This is useful when you want to build and send in one go without the user having to click two buttons.

**UI Components**

The dashboard uses simple, reusable UI components:

```typescript
function SectionCard({
  title,
  description,
  icon: Icon,
  children,
}: {
  title: string;
  description: string;
  icon: ComponentType<{ className?: string }>;
  children: ReactNode;
}) {
  return (
    <div className="rounded-2xl border...">
      {/* Header with icon and title */}
      {/* Content */}
    </div>
  );
}
```

This pattern keeps the UI consistent and makes it easy to add new sections.

### API Route: Gateway Handler (src/app/api/gateway/route.ts)

This is a Next.js API route. It's like a mini-server that handles HTTP POST requests.

**What it does**: Receives requests from the frontend, validates them, calls the Gateway service, and returns results.

**Key parts**:

**Request Validation**

```typescript
if (!body?.action) {
  return NextResponse.json({ error: 'Missing action' }, { status: 400 });
}

if (!body.transaction) {
  return NextResponse.json(
    { error: 'Missing transaction payload' },
    { status: 400 },
  );
}
```

This ensures the request is well-formed. If critical data is missing, we return a 400 Bad Request immediately.

**Action Routing**

The route switches on the action type:

```typescript
switch (body.action) {
  case 'build': {
    const transaction = decodeTransaction(body.transaction);
    const result = await service.buildGatewayTransaction(transaction, body.options as never);
    return NextResponse.json({
      transaction: result.transaction,
      latestBlockhash: result.latestBlockhash,
    });
  }
  case 'send': {
    const result = await service.sendGatewayTransaction(body.transaction, body.options as never);
    return NextResponse.json(result);
  }
  case 'buildAndSend': {
    const transaction = decodeTransaction(body.transaction);
    const result = await service.buildAndSend(transaction, body.options as never);
    return NextResponse.json(result);
  }
  case 'metrics': {
    return NextResponse.json({
      environment: serverEnv.SOLANA_CLUSTER,
      metrics: metricsStore.snapshot(),
    });
  }
  default:
    return NextResponse.json(
      { error: `Unknown action ${(body as GatewayAction).action}` },
      { status: 400 },
    );
}
```

Each action branch:
1. Validates and decodes input
2. Calls the appropriate service method
3. Returns JSON response

The `as never` cast is used to pass options to the service methods. It's a TypeScript workaround for complex nested types.

**Transaction Decoding**

```typescript
function decodeTransaction(serialized: string) {
  const buffer = Buffer.from(serialized, 'base64');
  try {
    return VersionedTransaction.deserialize(buffer);
  } catch (error) {
    console.warn('Failed to deserialize as VersionedTransaction, trying legacy', error);
    return Transaction.from(buffer);
  }
}
```

This handles both transaction types:
- VersionedTransaction (newer, more efficient)
- Transaction (legacy, still widely used)

If the new format fails, it falls back to the old format.

**Service Creation**

```typescript
function createService() {
  assertGatewayCredentials();

  const connection = new Connection(getRpcEndpoint(), {
    commitment: 'confirmed',
  });

  return new GatewayService({ connection });
}
```

This creates a fresh service instance for each request. The Solana Connection is configured to use the 'confirmed' commitment level, which means it waits for the transaction to be included in a block.

### Service Layer: GatewayService (src/lib/gateway/service.ts)

This layer contains business logic for transaction operations.

**What it does**: Orchestrates building and sending transactions, handles serialization, and manages the Solana connection.

**Key parts**:

**Class Structure**

```typescript
export class GatewayService {
  private readonly client: GatewayClient;

  constructor(private readonly options: GatewayServiceOptions) {
    this.client = options.client ?? getGatewayClient();
  }
}
```

The service holds a reference to the GatewayClient (for making API calls) and the Solana Connection (for network queries).

**Transaction Serialization**

```typescript
function serializeTransaction(transaction: Transaction | VersionedTransaction) {
  const serialized = Buffer.from(
    'version' in transaction
      ? transaction.serialize()
      : transaction.serialize({ requireAllSignatures: false }),
  );

  return serialized.toString('base64');
}
```

The `'version' in transaction` check determines which transaction type we're dealing with. VersionedTransaction has a version field, legacy Transaction doesn't.

The `requireAllSignatures: false` parameter is important. When building a transaction, you usually want to add instructions before all signatures are present. Setting this to false allows serialization without signatures.

**Build Method**

```typescript
async buildGatewayTransaction(
  transaction: Transaction | VersionedTransaction,
  options?: BuildGatewayTransactionOptions,
) {
  const serializedTransaction = serializeTransaction(transaction);
  return this.client.buildGatewayTransaction(serializedTransaction, options);
}
```

This method:
1. Takes a Solana Transaction object
2. Serializes it to base64
3. Calls the Gateway API
4. Returns the enhanced transaction

**Send Method**

```typescript
async sendGatewayTransaction(
  transaction: string,
  options?: SendTransactionOptions,
) {
  return this.client.sendTransaction(transaction, options);
}
```

This is simpler—it just passes the transaction payload to Gateway. The transaction is already serialized.

**Build and Send Pipeline**

```typescript
async buildAndSend(
  transaction: Transaction | VersionedTransaction,
  options?: BuildAndSendOptions,
): Promise<BuildAndSendResult> {
  const latestBlockhash = await this.options.connection.getLatestBlockhash();

  if (transaction instanceof Transaction) {
    transaction.recentBlockhash = latestBlockhash.blockhash;
  }

  const scopedOptions = options?.buildOptions ?? {};

  const buildResult = await this.buildGatewayTransaction(transaction, scopedOptions);

  const sendResult = await this.sendGatewayTransaction(
    buildResult.transaction,
    options?.sendOptions,
  );

  return {
    signature: sendResult.result,
    transaction: buildResult.transaction,
    latestBlockhash: buildResult.latestBlockhash,
    deliveryMethod: sendResult.deliveryMethod,
  };
}
```

This method combines building and sending:

1. Get the latest blockhash (needed for Transaction objects)
2. Assign blockhash to Transaction if needed (VersionedTransaction handles this internally)
3. Build the transaction
4. Send the built transaction
5. Return combined results

The `?? {}` syntax means "use an empty object if undefined". This ensures we always pass something to the method.

### Client Layer: GatewayClient (src/lib/gateway/client.ts)

This layer handles low-level communication with Gateway's API.

**What it does**: Constructs JSON-RPC requests, sends HTTP requests, parses responses, and records metrics.

**Key parts**:

**Class Structure**

```typescript
export class GatewayClient {
  private readonly gatewayUrl: string;

  constructor(private readonly fetchImpl: typeof fetch = fetch) {
    this.gatewayUrl = buildGatewayUrl('v1');
  }
}
```

The client stores the Gateway URL (e.g., `https://tpg.sanctum.so/v1/devnet`). The `fetchImpl` parameter allows dependency injection for testing.

**Request Method**

The core method that makes all API calls:

```typescript
private async request<T>(
  method: GatewayJsonRpcMethod,
  params: unknown[],
): Promise<T> {
  const startedAt = Date.now();
  
  const requestBody: JsonRpcRequest = {
    jsonrpc: '2.0',
    id: randomId('rpc'),
    method,
    params,
  };

  const response = await this.fetchImpl(this.gatewayUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(requestBody),
  });

  if (!response.ok) {
    const bodyText = await response.text();
    const meta: GatewayRequestMeta = {
      startedAt,
      completedAt: Date.now(),
      method,
      status: 'failure',
      error: `${response.status} ${response.statusText}`,
    };
    metricsStore.record(meta);

    throw new GatewayHttpError(response.status, response.statusText, bodyText);
  }

  const json = (await response.json()) as JsonRpcResponse<T>;

  if ('error' in json) {
    const meta: GatewayRequestMeta = {
      startedAt,
      completedAt: Date.now(),
      method,
      status: 'failure',
      error: `${json.error.code}: ${json.error.message}`,
    };
    metricsStore.record(meta);

    throw new GatewayRpcError(json.error.code, json.error.message, json.error.data);
  }

  const meta: GatewayRequestMeta = {
    startedAt,
    completedAt: Date.now(),
    method,
    status: 'success',
  };
  metricsStore.record(meta);

  return json.result;
}
```

Flow:
1. Record start time for latency calculation
2. Build JSON-RPC request body
3. Send HTTP POST request
4. Check for HTTP errors (network issues)
5. Parse JSON response
6. Check for RPC errors (business logic issues)
7. Record metrics for success or failure
8. Return result or throw error

**Public Methods**

Each public method wraps the private request method:

```typescript
async buildGatewayTransaction(
  transaction: string,
  options?: BuildGatewayTransactionOptions,
): Promise<BuildGatewayTransactionResult> {
  return this.request<BuildGatewayTransactionResult>(
    'buildGatewayTransaction',
    [transaction, options ?? {}],
  );
}
```

The `?? {}` ensures we always pass an object, even if options is undefined.

**Singleton Pattern**

```typescript
let client: GatewayClient | null = null;

export function getGatewayClient() {
  if (!client) {
    client = new GatewayClient();
  }
  return client;
}
```

This ensures only one client instance is created. Subsequent calls return the same instance. This is useful for caching and resource management.

### Types: Type Definitions (src/lib/gateway/types.ts)

This file defines all the TypeScript types used throughout the application.

**What it does**: Provides type safety and documentation for data structures.

**Key parts**:

**JSON-RPC Types**

These mirror the JSON-RPC 2.0 specification:

```typescript
export interface JsonRpcRequest {
  jsonrpc: JsonRpcVersion;
  id: JsonRpcId;
  method: GatewayJsonRpcMethod;
  params?: unknown[];
}

export interface JsonRpcSuccess<T> {
  jsonrpc: JsonRpcVersion;
  id: JsonRpcId;
  result: T;
}

export interface JsonRpcError {
  jsonrpc: JsonRpcVersion;
  id: JsonRpcId;
  error: {
    code: number;
    message: string;
    data?: unknown;
  };
}
```

The `<T>` is a generic parameter. `JsonRpcSuccess<string>` means a success response containing a string.

**Method Enumeration**

```typescript
export type GatewayJsonRpcMethod =
  | 'getTipInstructions'
  | 'buildGatewayTransaction'
  | 'sendTransaction';
```

Using a union type ensures only valid method names are used.

**Option Types**

```typescript
export interface BuildGatewayTransactionOptions {
  encoding?: GatewayEncoding;
  skipSimulation?: boolean;
  skipPriorityFee?: boolean;
  cuPriceRange?: Exclude<PriorityRange, 'max'>;
  jitoTipRange?: PriorityRange;
  expireInSlots?: number;
  deliveryMethodType?: DeliveryMethodType;
}
```

The `Exclude<PriorityRange, 'max'>` means "all priority ranges except 'max'". TypeScript ensures type safety at compile time.

### Metrics: Observability (src/lib/observability/metrics.ts)

This module tracks every Gateway request for observability.

**What it does**: Records request metrics (success, failure, latency) and provides snapshots for the UI.

**Key parts**:

**Metrics Store**

```typescript
class MetricsStore {
  private readonly methodStats: Record<GatewayJsonRpcMethod, MethodStats>;
  private readonly events: TransactionEvent[];

  constructor() {
    this.methodStats = {
      buildGatewayTransaction: { success: 0, failure: 0, latencies: [] },
      sendTransaction: { success: 0, failure: 0, latencies: [] },
      getTipInstructions: { success: 0, failure: 0, latencies: [] },
    };
    this.events = [];
  }
}
```

The store maintains two data structures:
1. `methodStats`: Aggregated stats per method
2. `events`: Detailed event log for recent requests

**Record Method**

```typescript
record(meta: GatewayRequestMeta) {
  if (!meta.completedAt) {
    meta.completedAt = Date.now();
  }

  const latency = meta.completedAt - meta.startedAt;
  const stats = this.methodStats[meta.method];

  if (meta.status === 'success') {
    stats.success += 1;
  } else {
    stats.failure += 1;
  }

  stats.latencies.push(latency);
  if (stats.latencies.length > 200) {
    stats.latencies.shift();
  }

  this.events.unshift({
    id: randomId('event'),
    method: meta.method,
    status: meta.status,
    timestamp: meta.completedAt,
    latency,
    error: meta.error,
  });

  if (this.events.length > 200) {
    this.events.pop();
  }
}
```

The method:
1. Calculates latency
2. Updates success/failure counters
3. Appends latency to array
4. Trims array if too long
5. Creates event object
6. Prepends to events array (newest first)
7. Trims events if too long

The 200-item limit prevents unbounded memory growth.

**Snapshot Method**

```typescript
snapshot(): MetricsSnapshot {
  const methodEntries = Object.entries(this.methodStats).map(
    ([method, stats]) => {
      const total = stats.success + stats.failure;
      const latencies = [...stats.latencies].sort((a, b) => a - b);

      const averageLatency =
        latencies.length === 0
          ? 0
          : latencies.reduce((acc, item) => acc + item, 0) /
            latencies.length;

      const index = Math.min(
        latencies.length - 1,
        Math.floor(latencies.length * 0.95),
      );

      const p95Latency = latencies.length === 0 ? 0 : latencies[index];

      return [method, {
        success: stats.success,
        failure: stats.failure,
        total,
        averageLatency,
        p95Latency,
      }];
    },
  );

  return {
    methods: Object.fromEntries(methodEntries),
    recentEvents: [...this.events],
  };
}
```

This generates a snapshot of current metrics:
1. Calculate total requests per method
2. Sort latencies for percentile calculation
3. Calculate average latency
4. Calculate p95 latency (95th percentile)
5. Return aggregated data and recent events

The spread operators (`[...latencies]`, `[...this.events]`) create copies to prevent mutation of internal state.

## Key Patterns

### Dependency Injection

Throughout the codebase, dependencies are injected rather than created internally:

```typescript
// GatewayService accepts a client
constructor(private readonly options: GatewayServiceOptions) {
  this.client = options.client ?? getGatewayClient();
}

// GatewayClient accepts fetch implementation
constructor(private readonly fetchImpl: typeof fetch = fetch) {
  // ...
}
```

This pattern makes testing easier—you can inject mock implementations.

### Error Handling Strategy

Errors flow from client to service to API route:

```
GatewayClient throws error
  ↓
GatewayService propagates error
  ↓
API route catches and returns HTTP error
  ↓
Frontend displays error to user
```

Each layer handles what it can and bubbles up what it can't.

### Metrics First

Metrics are recorded in the client layer before any error is thrown:

```typescript
const meta: GatewayRequestMeta = {
  startedAt,
  completedAt: Date.now(),
  method,
  status: 'failure',
  error: 'message',
};
metricsStore.record(meta);  // Record before throwing

throw new GatewayHttpError(/* ... */);
```

This ensures every request is tracked, successful or not.

## Code Examples

### Example 1: Building a Transaction

```typescript
// 1. User provides base64 transaction
const userTransaction = 'AQAA...';  // Truncated base64

// 2. Frontend sends to API
const result = await gatewayRequest({
  action: 'build',
  transaction: userTransaction,
  options: {
    cuPriceRange: 'high',
    jitoTipRange: 'medium',
  },
});

// 3. API route creates service
const service = new GatewayService({ connection });

// 4. Service serializes and calls client
const serialized = Buffer.from(transaction).toString('base64');
return client.buildGatewayTransaction(serialized, options);

// 5. Client makes JSON-RPC request
POST https://tpg.sanctum.so/v1/devnet?apiKey=...
{
  "method": "buildGatewayTransaction",
  "params": [serialized, options]
}

// 6. Gateway returns enhanced transaction
{
  "transaction": "BRBB...",
  "latestBlockhash": { ... }
}

// 7. Result flows back to user
// 8. UI displays enhanced transaction
```

### Example 2: Sending a Transaction

```typescript
// 1. User clicks "Send"
const transaction = 'BRBB...';  // From build step

// 2. Frontend sends to API
const result = await gatewayRequest({
  action: 'send',
  transaction,
  options: { encoding: 'base64' },
});

// 3. Service calls client
return client.sendTransaction(transaction, options);

// 4. Client makes JSON-RPC request
POST https://tpg.sanctum.so/v1/devnet?apiKey=...
{
  "method": "sendTransaction",
  "params": [transaction, options]
}

// 5. Gateway dispatches to multiple paths
// Path 1: RPC → Success
// Path 2: Jito → Cancelled
// Result: Transaction landed via RPC, Jito tip refunded

// 6. Gateway returns signature
{
  "result": "5x7...",
  "deliveryMethod": "rpc"
}

// 7. Result flows back to user
// 8. UI displays signature and logs success
```

### Example 3: Metrics Collection

```typescript
// Request starts
const startedAt = Date.now();  // e.g., 1000

// Request completes
const completedAt = Date.now();  // e.g., 1450

// Metrics recorded
metricsStore.record({
  startedAt: 1000,
  completedAt: 1450,
  method: 'buildGatewayTransaction',
  status: 'success',
});

// Metrics updated
// methodStats['buildGatewayTransaction'].success += 1
// methodStats['buildGatewayTransaction'].latencies.push(450)

// UI polls for snapshot
const snapshot = metricsStore.snapshot();
// {
//   methods: {
//     buildGatewayTransaction: {
//       success: 5,
//       failure: 1,
//       total: 6,
//       averageLatency: 423.33,
//       p95Latency: 567
//     }
//   },
//   recentEvents: [...]
// }

// UI displays updated metrics
```

These examples show the complete flow from user interaction to Gateway API to result display.

