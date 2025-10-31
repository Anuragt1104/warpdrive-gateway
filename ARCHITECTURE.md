# WarpDrive Gateway Architecture

This document provides an in-depth explanation of how WarpDrive Gateway works, from user interaction to Solana network delivery.

## Table of Contents

- [System Overview](#system-overview)
- [Component Deep Dive](#component-deep-dive)
- [Data Flow](#data-flow)
- [Error Handling](#error-handling)
- [Observability](#observability)
- [Security Considerations](#security-considerations)

## System Overview

WarpDrive Gateway is a transaction management dashboard that sits between your application and the Solana network. It provides:

1. **Transaction Enhancement**: Adds priority fees, compute budgets, and tip strategies
2. **Intelligent Delivery**: Routes transactions through multiple paths simultaneously
3. **Real-time Monitoring**: Tracks every transaction with live telemetry
4. **Cost Optimization**: Refunds unnecessary fees when multiple delivery methods succeed

### Technology Stack

- **Next.js 15**: Full-stack React framework with API routes
- **TypeScript**: Type-safe JavaScript
- **React Hook Form**: Form state management
- **Zod**: Runtime validation
- **SWR**: Client-side data fetching with automatic revalidation
- **Tailwind CSS**: Utility-first styling
- **Solana Web3.js**: Solana blockchain interaction
- **Vitest**: Unit testing

### High-Level Architecture

```
┌──────────────────────────────────────────────────────────────────────┐
│                        Browser (Client)                              │
│                                                                       │
│  ┌────────────────────────────────────────────────────────────────┐  │
│  │  React UI Components                                            │  │
│  │  - Form inputs (transaction, priority, options)                │  │
│  │  - Real-time metrics display                                    │  │
│  │  - Event log viewer                                             │  │
│  │  - Status indicators                                            │  │
│  └────────────────────────────────────────────────────────────────┘  │
│                              │                                       │
│                              │ HTTP POST /api/gateway                │
│                              ▼                                       │
└──────────────────────────────────────────────────────────────────────┘
                             │
                             ▼
┌──────────────────────────────────────────────────────────────────────┐
│                      Next.js Server                                  │
│                                                                       │
│  ┌────────────────────────────────────────────────────────────────┐  │
│  │  API Route Handler (POST /api/gateway)                         │  │
│  │  - Validates incoming request                                   │  │
│  │  - Decodes base64 transaction                                   │  │
│  │  - Routes to appropriate action                                 │  │
│  └────────────────────────────────────────────────────────────────┘  │
│                              │                                       │
│                              │ Service method calls                   │
│                              ▼                                       │
│  ┌────────────────────────────────────────────────────────────────┐  │
│  │  GatewayService                                                │  │
│  │  - Business logic for transaction operations                   │  │
│  │  - Serialization/deserialization                               │  │
│  │  - Orchestrates build-and-send pipeline                        │  │
│  └────────────────────────────────────────────────────────────────┘  │
│                              │                                       │
│                              │ Client method calls                    │
│                              ▼                                       │
│  ┌────────────────────────────────────────────────────────────────┐  │
│  │  GatewayClient                                                 │  │
│  │  - JSON-RPC request construction                               │  │
│  │  - HTTP communication                                          │  │
│  │  - Error parsing                                               │  │
│  │  - Metrics recording                                           │  │
│  └────────────────────────────────────────────────────────────────┘  │
└──────────────────────────────────────────────────────────────────────┘
                             │
                             │ JSON-RPC over HTTP
                             ▼
┌──────────────────────────────────────────────────────────────────────┐
│                    Sanctum Gateway API                               │
│                                                                       │
│  ┌────────────────────────────────────────────────────────────────┐  │
│  │  buildGatewayTransaction                                       │  │
│  │  - Analyzes transaction                                        │  │
│  │  - Determines compute requirements                             │  │
│  │  - Calculates priority fees                                    │  │
│  │  - Adds tip instructions                                       │  │
│  └────────────────────────────────────────────────────────────────┘  │
│                                                                       │
│  ┌────────────────────────────────────────────────────────────────┐  │
│  │  sendTransaction                                               │  │
│  │  - Selects delivery methods                                    │  │
│  │  - Submits to RPC/Jito/Sender                                  │  │
│  │  - Monitors for first success                                  │  │
│  │  - Cancels other attempts                                      │  │
│  │  - Refunds unnecessary fees                                    │  │
│  └────────────────────────────────────────────────────────────────┘  │
└──────────────────────────────────────────────────────────────────────┘
                             │
                             │ Transaction submission
                             ▼
┌──────────────────────────────────────────────────────────────────────┐
│                       Solana Network                                 │
│                                                                       │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐              │
│  │ RPC Endpoint │  │ Jito Bundler │  │   Sanctum    │              │
│  │              │  │              │  │   Sender     │              │
│  └──────────────┘  └──────────────┘  └──────────────┘              │
└──────────────────────────────────────────────────────────────────────┘
```

## Component Deep Dive

### Frontend: Dashboard UI (src/app/page.tsx)

The main dashboard is a single-page application with three sections:

**1. Build Transaction Section**
- Accepts base64 serialized transaction
- Configurable options:
  - Compute unit price range (low, medium, high)
  - Jito tip range (low, medium, high, max)
  - Skip simulation toggle
  - Skip priority fee toggle
- On submit: Calls build action
- Displays: Enhanced transaction with blockhash info

**2. Send Transaction Section**
- Accepts transaction payload (from build or manual entry)
- Configurable options:
  - Encoding (base64 or base58)
  - Start slot (optional, for Jito bundles)
- On submit: Calls send action
- Displays: Transaction signature and delivery method

**3. Observability Panels**
- Live telemetry table: Success rates, latencies per method
- Recent events: Last 5 transactions with status and timing
- Execution log: User-visible operations with timestamps

**State Management**

The dashboard uses React's useState for local component state:
- Form state managed by React Hook Form
- Results cached in component state (buildResult, sendResult)
- Error state stored separately (buildError, sendError)
- Log entries stored in array with automatic pruning

**Real-time Updates**

SWR (stale-while-revalidate) fetches metrics every 4 seconds:
```typescript
const { data: metricsData } = useSWR(
  'gateway-metrics',
  () => gatewayRequest({ action: 'metrics' }),
  { refreshInterval: 4000 }
);
```

This ensures the dashboard always shows recent activity without manual refresh.

### API Route: Gateway Handler (src/app/api/gateway/route.ts)

The API route is a Next.js API endpoint that handles all Gateway operations.

**Actions**

The route supports three main actions:

1. **build**: Enhance transaction with priority fees and compute budgets
2. **send**: Dispatch transaction through Gateway
3. **buildAndSend**: Perform both operations in sequence
4. **metrics**: Return current observability data

**Request Flow**

```
POST /api/gateway
│
├─ Parse request body → GatewayAction
│
├─ Validate action is present
│
├─ If action is "metrics" → Return metrics snapshot
│
├─ If action is build/send/buildAndSend:
│  ├─ Validate transaction payload
│  ├─ Create GatewayService instance
│  ├─ Decode base64 transaction (if needed)
│  └─ Route to appropriate service method
│
└─ Return JSON response or error
```

**Service Creation**

Each request creates a fresh GatewayService:
```typescript
function createService() {
  assertGatewayCredentials(); // Ensure API key is configured
  
  const connection = new Connection(getRpcEndpoint(), {
    commitment: 'confirmed',
  });
  
  return new GatewayService({ connection });
}
```

This ensures proper isolation and connection management.

**Transaction Decoding**

The route handles both legacy and versioned transactions:
```typescript
function decodeTransaction(serialized: string) {
  const buffer = Buffer.from(serialized, 'base64');
  try {
    return VersionedTransaction.deserialize(buffer);
  } catch {
    return Transaction.from(buffer);
  }
}
```

### Service Layer: GatewayService (src/lib/gateway/service.ts)

The service layer provides business logic for transaction operations.

**Class Structure**

```typescript
export class GatewayService {
  private readonly client: GatewayClient;
  
  constructor(private readonly options: GatewayServiceOptions) {
    this.client = options.client ?? getGatewayClient();
  }
  
  // Public methods
  async buildGatewayTransaction(...)
  async sendGatewayTransaction(...)
  async buildAndSend(...)
}
```

**Serialization**

The service handles both legacy Transaction and VersionedTransaction:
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

**Build and Send Pipeline**

The `buildAndSend` method orchestrates the complete flow:

1. Get latest blockhash from Solana connection
2. Assign blockhash to transaction
3. Build transaction through Gateway
4. Send enhanced transaction
5. Return combined result

This is useful for applications that want to handle both steps together.

### Client Layer: GatewayClient (src/lib/gateway/client.ts)

The client layer handles low-level JSON-RPC communication with Gateway.

**JSON-RPC Format**

Gateway uses standard JSON-RPC 2.0:
```json
{
  "jsonrpc": "2.0",
  "id": "unique-request-id",
  "method": "buildGatewayTransaction",
  "params": ["base64-transaction", { "options": "here" }]
}
```

**Request Construction**

Every request follows this pattern:
```typescript
async request<T>(method: GatewayJsonRpcMethod, params: unknown[]): Promise<T> {
  const startedAt = Date.now();
  
  const requestBody: JsonRpcRequest = {
    jsonrpc: '2.0',
    id: randomId('rpc'),
    method,
    params,
  };
  
  const response = await fetch(this.gatewayUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(requestBody),
  });
  
  // Handle response...
}
```

**Error Handling**

The client distinguishes between HTTP errors and RPC errors:

**HTTP Errors** (network issues, server down):
```typescript
if (!response.ok) {
  throw new GatewayHttpError(status, statusText, bodyText);
}
```

**RPC Errors** (business logic errors from Gateway):
```typescript
if ('error' in json) {
  throw new GatewayRpcError(code, message, data);
}
```

**Metrics Recording**

Every request is recorded before returning:
```typescript
const meta: GatewayRequestMeta = {
  startedAt,
  completedAt: Date.now(),
  method,
  status: 'success' | 'failure',
  error?: string,
};

metricsStore.record(meta);
```

This enables observability without additional instrumentation.

### Observability: Metrics Store (src/lib/observability/metrics.ts)

The metrics store aggregates request data in-memory.

**Data Structure**

For each Gateway method (buildGatewayTransaction, sendTransaction, etc.):
```typescript
type MethodStats = {
  success: number;      // Count of successful requests
  failure: number;      // Count of failed requests
  latencies: number[];  // Array of latency measurements
};
```

Recent events are stored separately:
```typescript
type TransactionEvent = {
  id: string;
  method: GatewayJsonRpcMethod;
  status: 'success' | 'failure';
  timestamp: number;
  latency: number;
  error?: string;
};
```

**Record Flow**

When a request completes:
1. Calculate latency (completedAt - startedAt)
2. Update success or failure count
3. Add latency to array
4. Trim latencies to last 200 measurements
5. Create event and add to events array
6. Trim events to last 200

**Snapshot Generation**

When metrics are requested:
```typescript
snapshot(): MetricsSnapshot {
  // For each method
  const total = stats.success + stats.failure;
  const averageLatency = mean(stats.latencies);
  const p95Latency = percentile(stats.latencies, 0.95);
  
  return {
    methods: { /* per-method stats */ },
    recentEvents: this.events,
  };
}
```

The p95 latency is calculated by sorting latencies and taking the 95th percentile element.

### Configuration: Environment Variables (src/config/)

**Server Environment (env.ts)**

Validated with Zod schema:
```typescript
const serverEnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']),
  GATEWAY_API_KEY: z.string().min(1).optional(),
  GATEWAY_BASE_URL: z.string().url(),
  SOLANA_CLUSTER: z.enum(['mainnet', 'devnet']),
  RPC_ENDPOINT: z.string().url().optional(),
});
```

Provides helper functions:
- `assertGatewayCredentials()`: Throws if API key missing
- `buildGatewayUrl(version)`: Constructs Gateway URL with API key
- `getRpcEndpoint()`: Returns custom or default RPC endpoint

**Public Environment (public-env.ts)**

Safe to expose to browser:
```typescript
{
  solanaCluster: 'devnet',
  gatewayBaseUrl: 'https://tpg.sanctum.so',
}
```

Used for display-only UI elements.

## Data Flow

### Building a Transaction

```
User pastes base64 transaction
  │
  ▼
Frontend validates with Zod schema
  │
  ▼
POST /api/gateway { action: 'build', transaction: '...' }
  │
  ▼
API route decodes base64 → Solana Transaction
  │
  ▼
GatewayService.buildGatewayTransaction(transaction, options)
  │
  ▼
GatewayClient.serialize(transaction) → base64
  │
  ▼
JSON-RPC POST to Gateway API
  {
    method: 'buildGatewayTransaction',
    params: ['base64-transaction', { cuPriceRange: 'medium', ... }]
  }
  │
  ▼
Gateway analyzes transaction
  ├─ Determines compute requirements
  ├─ Calculates priority fee based on network state
  ├─ Adds compute budget instruction
  └─ Adds tip instruction (if Jito enabled)
  │
  ▼
Gateway returns enhanced transaction
  {
    transaction: 'new-base64',
    latestBlockhash: { blockhash: '...', lastValidBlockHeight: '...' }
  }
  │
  ▼
Client records metrics (success, latency)
  │
  ▼
Service returns result to API route
  │
  ▼
API route returns JSON to frontend
  │
  ▼
Frontend updates UI:
  - Shows blockhash info
  - Pre-fills send form
  - Appends to log
```

### Sending a Transaction

```
User clicks "Send transaction"
  │
  ▼
Frontend validates transaction payload
  │
  ▼
POST /api/gateway { action: 'send', transaction: '...' }
  │
  ▼
GatewayService.sendGatewayTransaction(transaction, options)
  │
  ▼
GatewayClient makes JSON-RPC request
  {
    method: 'sendTransaction',
    params: ['base64-transaction', { encoding: 'base64', startSlot: 123 }]
  }
  │
  ▼
Gateway determines delivery strategy
  ├─ Network health check
  ├─ RPC latency measurement
  └─ Jito bundle slot availability
  │
  ▼
Gateway submits to multiple paths simultaneously
  ├─ Path 1: RPC endpoint
  ├─ Path 2: Jito bundle
  └─ Path 3: Sanctum Sender
  │
  ▼
First successful submission wins
  ├─ Transaction signature returned
  └─ Other paths cancelled
  │
  ▼
If RPC succeeds and Jito was attempted:
  └─ Jito tip refunded
  │
  ▼
Gateway returns result
  {
    result: 'transaction-signature',
    deliveryMethod: 'rpc' | 'jito' | 'sanctum-sender'
  }
  │
  ▼
Client records metrics
  │
  ▼
Frontend displays signature and delivery method
```

### Metrics Collection

```
GatewayClient makes request
  │
  ▼
Record start time: startedAt = Date.now()
  │
  ▼
Execute HTTP request to Gateway
  │
  ▼
Response received
  │
  ▼
Record completion time: completedAt = Date.now()
  │
  ▼
Determine status (success or failure)
  │
  ▼
Calculate latency: completedAt - startedAt
  │
  ▼
Update method statistics
  - Increment success or failure counter
  - Add latency to array
  - Trim array if > 200 entries
  │
  ▼
Create event object
  {
    id: randomId('event'),
    method: 'buildGatewayTransaction',
    status: 'success',
    timestamp: completedAt,
    latency: 123,
    error?: '...'
  }
  │
  ▼
Add to events array
  - Unshift to front
  - Trim if > 200 entries
  │
  ▼
Frontend polls /api/gateway { action: 'metrics' }
  │
  ▼
API route calls metricsStore.snapshot()
  │
  ▼
Metrics store calculates aggregates
  - Total requests per method
  - Success rate
  - Average latency
  - p95 latency
  │
  ▼
Return to frontend
  {
    environment: 'devnet',
    metrics: {
      methods: { ... },
      recentEvents: [ ... ]
    }
  }
  │
  ▼
Frontend updates UI every 4 seconds
```

## Error Handling

### Error Types

**Validation Errors**

Zod schemas validate input at multiple layers:
- Frontend: Form inputs validated before submission
- API route: Request body validated before processing
- Service: Transaction objects validated before serialization

```typescript
const buildFormSchema = z.object({
  transaction: z.string().min(1, 'Provide a base64 serialized transaction'),
  cuPriceRange: z.enum(['low', 'medium', 'high']).optional(),
  // ...
});
```

**HTTP Errors**

Network-level failures:
- Connection refused
- Timeout
- Invalid HTTP status codes

GatewayClient throws GatewayHttpError with status and status text.

**RPC Errors**

Business logic failures from Gateway:
- Invalid transaction
- Network fee too low
- Compute budget exceeded

GatewayClient throws GatewayRpcError with error code, message, and optional data.

**Serialization Errors**

Transaction encoding/decoding failures:
- Invalid base64
- Corrupted transaction data
- Unsupported transaction version

Caught in API route with fallback logic.

### Error Propagation

```
Gateway RPC Error
  │
  ▼
GatewayClient.request() throws GatewayRpcError
  │
  ▼
Metrics recorded with status: 'failure', error: 'message'
  │
  ▼
GatewayService.buildGatewayTransaction() propagates error
  │
  ▼
API route POST handler catches error
  │
  ▼
Returns generic error: { error: 'Gateway API request failed' }
  │
  ▼
Frontend catches HTTP error
  │
  ▼
Displays error in UI
  - Show error state
  - Clear loading indicator
  - Append to log: 'Failed to send transaction'
```

### Error Recovery

The dashboard includes several recovery mechanisms:

1. **Automatic retry**: SWR retries failed metrics requests
2. **Clear error state**: User can retry failed operations
3. **Preserve transaction**: Built transaction remains in send form
4. **Log persistence**: Errors logged for debugging

## Observability

### Metrics Granularity

Metrics are tracked per method, not per transaction:
- `buildGatewayTransaction`
- `sendTransaction`
- `getTipInstructions`

This provides insight into which Gateway operations are performing well.

### Latency Percentiles

Two latency metrics are calculated:

**Average Latency**: Mean of all latencies
```typescript
averageLatency = sum(latencies) / count(latencies)
```

**p95 Latency**: 95th percentile of latencies
```typescript
sortedLatencies = sort(latencies)
index = floor(length * 0.95)
p95Latency = sortedLatencies[index]
```

The p95 metric is important because it shows the worst-case performance most users experience.

### Recent Events

The dashboard displays the last 5 events, but stores up to 200:
- Event ID for tracking
- Method name for categorization
- Status badge for quick scanning
- Timestamp for temporal context
- Latency for performance assessment
- Error message for debugging

Events are automatically aged out to prevent unbounded memory growth.

## Security Considerations

### API Key Protection

The Gateway API key is never exposed to the browser:
- Stored only in server environment variables
- Used only in API route and GatewayClient
- Validated server-side before Gateway requests

### Transaction Handling

Transactions are handled securely:
- Decoded only on the server
- Never logged in full (truncated display)
- Sent to Gateway immediately, not stored

### Error Messages

Error messages are sanitized:
- Detailed errors logged server-side
- Generic messages returned to client
- Stack traces not exposed

### CORS and CSP

Next.js provides default security headers:
- No CORS configuration needed (same-origin requests)
- CSP can be configured via headers
- XSS protection through React's escaping

### Rate Limiting

Gateway implements rate limiting:
- Dashboard respects Gateway's limits
- Errors surfaced to users
- Metrics track rate limit hits

## Testing Strategy

### Unit Tests

Test individual components in isolation:

```typescript
describe('GatewayClient', () => {
  it('handles HTTP errors', async () => {
    const client = new GatewayClient(mockFetch);
    await expect(client.buildGatewayTransaction(...))
      .rejects.toThrow(GatewayHttpError);
  });
});
```

### Integration Tests

Test component interactions:

```typescript
describe('GatewayService', () => {
  it('builds and sends transaction', async () => {
    const service = new GatewayService({ connection, client: mockClient });
    const result = await service.buildAndSend(mockTransaction);
    expect(result.signature).toBeDefined();
  });
});
```

### E2E Tests

Test complete user flows:
- Build transaction through dashboard
- Send transaction and verify receipt
- Check metrics update

## Performance Considerations

### In-Memory Metrics

Metrics are stored in memory for speed:
- No database queries
- Instant snapshot generation
- Automatic pruning to prevent memory leaks

### SWR Caching

Frontend uses SWR for intelligent caching:
- Stale data shown immediately
- Background revalidation
- 4-second refresh interval

### Transaction Serialization

Buffers used for efficient encoding:
- Direct binary manipulation
- Base64 encoding only when needed
- Minimal allocations

### Connection Pooling

Solana connection is reused:
- One connection per service instance
- No connection overhead per request
- Automatic reconnection on failure

## Future Enhancements

Potential improvements to the architecture:

1. **Persistent Metrics**: Store metrics in database for historical analysis
2. **Webhook Integration**: Real-time transaction status updates
3. **Multi-account Support**: Manage multiple Solana keypairs
4. **Transaction Templates**: Save frequently used configurations
5. **Batch Operations**: Build/send multiple transactions
6. **Custom Delivery Weights**: Configure round-robin probabilities
7. **A/B Testing**: Compare delivery strategies
8. **Cost Analysis**: Track and optimize transaction costs

