# WarpDrive Gateway Visual Guide

This guide uses diagrams and visual representations to help you understand how WarpDrive Gateway works.

## Table of Contents

- [System Architecture Diagrams](#system-architecture-diagrams)
- [Transaction Flow Diagrams](#transaction-flow-diagrams)
- [UI Component Breakdown](#ui-component-breakdown)
- [Data Flow Visualizations](#data-flow-visualizations)

## System Architecture Diagrams

### High-Level System Architecture

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                                                                              │
│                          WarpDrive Gateway Dashboard                         │
│                                                                              │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│  ┌────────────────────────────────────────────────────────────────────────┐ │
│  │                         User Interface                                  │ │
│  │  ┌────────────────┐  ┌────────────────┐  ┌────────────────┐          │ │
│  │  │  Build Section │  │  Send Section  │  │   Telemetry    │          │ │
│  │  └────────────────┘  └────────────────┘  └────────────────┘          │ │
│  │                                                                          │ │
│  │  ┌────────────────┐  ┌────────────────┐  ┌────────────────┐          │ │
│  │  │   Metrics      │  │   Events Log   │  │  Execution Log │          │ │
│  │  └────────────────┘  └────────────────┘  └────────────────┘          │ │
│  └────────────────────────────────────────────────────────────────────────┘ │
│                              │                                               │
│                              │ HTTP POST /api/gateway                        │
│                              ▼                                               │
│  ┌────────────────────────────────────────────────────────────────────────┐ │
│  │                         API Layer                                      │ │
│  │  - Validates requests                                                  │ │
│  │  - Decodes transactions                                                │ │
│  │  - Routes to service methods                                           │ │
│  └────────────────────────────────────────────────────────────────────────┘ │
│                              │                                               │
│                              │ Service calls                                  │
│                              ▼                                               │
│  ┌────────────────────────────────────────────────────────────────────────┐ │
│  │                       Service Layer                                    │ │
│  │  - Business logic                                                      │ │
│  │  - Transaction serialization                                           │ │
│  │  - Build and send orchestration                                        │ │
│  └────────────────────────────────────────────────────────────────────────┘ │
│                              │                                               │
│                              │ Client calls                                   │
│                              ▼                                               │
│  ┌────────────────────────────────────────────────────────────────────────┐ │
│  │                       Client Layer                                     │ │
│  │  - JSON-RPC request construction                                       │ │
│  │  - HTTP communication                                                  │ │
│  │  - Metrics recording                                                   │ │
│  └────────────────────────────────────────────────────────────────────────┘ │
│                              │                                               │
│                              │ JSON-RPC                                       │
│                              ▼                                               │
└─────────────────────────────────────────────────────────────────────────────┘
                              │
                              │
                              ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                      Sanctum Gateway API                                     │
│                                                                              │
│  ┌────────────────────────────────────────────────────────────────────────┐ │
│  │                    buildGatewayTransaction                              │ │
│  │  - Analyzes compute requirements                                       │ │
│  │  - Calculates priority fees                                            │ │
│  │  - Adds tip instructions                                               │ │
│  └────────────────────────────────────────────────────────────────────────┘ │
│                                                                              │
│  ┌────────────────────────────────────────────────────────────────────────┐ │
│  │                         sendTransaction                                │ │
│  │  - Multi-path delivery                                                 │ │
│  │  - First-success wins                                                  │ │
│  │  - Fee refunds                                                         │ │
│  └────────────────────────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────────────────────┘
                              │
                              │
                              ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                       Solana Network                                        │
│                                                                              │
│  ┌─────────────────┐  ┌─────────────────┐  ┌─────────────────┐           │
│  │ RPC Endpoint    │  │  Jito Bundler   │  │  Sanctum Sender │           │
│  │                 │  │                 │  │                 │           │
│  │ ● Immediate     │  │ ● Guaranteed    │  │ ● Simple        │           │
│  │ ● Variable cost │  │ ● Higher tip    │  │ ● Fixed cost    │           │
│  └─────────────────┘  └─────────────────┘  └─────────────────┘           │
└─────────────────────────────────────────────────────────────────────────────┘
```

### Component Interaction Diagram

```
┌─────────────┐
│   Browser   │
│             │
│   page.tsx  │
└──────┬──────┘
       │
       │ 1. User submits form
       │
       ▼
┌──────────────────────────────────────────┐
│  React Hook Form Validation              │
│  ┌────────────────────────────────────┐  │
│  │ buildFormSchema: Zod validation    │  │
│  │  - transaction: must be base64     │  │
│  │  - cuPriceRange: low|medium|high   │  │
│  │  - jitoTipRange: low|medium|high   │  │
│  └────────────────────────────────────┘  │
└──────┬─────────────────────────────────────┘
       │
       │ 2. POST /api/gateway
       │
       ▼
┌──────────────────────────────────────────┐
│  API Route Handler                       │
│  ┌────────────────────────────────────┐  │
│  │  - Validates action                │  │
│  │  - Validates transaction payload   │  │
│  │  - Creates GatewayService          │  │
│  │  - Decodes base64 transaction      │  │
│  │  - Routes to service method        │  │
│  └────────────────────────────────────┘  │
└──────┬─────────────────────────────────────┘
       │
       │ 3. service.buildGatewayTransaction()
       │
       ▼
┌──────────────────────────────────────────┐
│  GatewayService                          │
│  ┌────────────────────────────────────┐  │
│  │  - Serializes Transaction object   │  │
│  │  - Calls GatewayClient             │  │
│  │  - Returns result                  │  │
│  └────────────────────────────────────┘  │
└──────┬─────────────────────────────────────┘
       │
       │ 4. client.buildGatewayTransaction()
       │
       ▼
┌──────────────────────────────────────────┐
│  GatewayClient                           │
│  ┌────────────────────────────────────┐  │
│  │  - Constructs JSON-RPC request     │  │
│  │  - Sends HTTP POST to Gateway      │  │
│  │  - Parses response                 │  │
│  │  - Records metrics                 │  │
│  │  - Returns result or throws error  │  │
│  └────────────────────────────────────┘  │
└──────┬─────────────────────────────────────┘
       │
       │ 5. JSON-RPC to Gateway API
       │
       ▼
┌──────────────────────────────────────────┐
│  Sanctum Gateway                         │
│  ┌────────────────────────────────────┐  │
│  │  - Analyzes transaction            │  │
│  │  - Calculates priority fees        │  │
│  │  - Adds compute budget             │  │
│  │  - Returns enhanced transaction    │  │
│  └────────────────────────────────────┘  │
└──────┬─────────────────────────────────────┘
       │
       │ 6. Enhanced transaction response
       │
       ▼
       │ (Return to GatewayClient)
       ▼ (Return to GatewayService)
       ▼ (Return to API Route)
       ▼ (Return to Frontend)
       ▼
┌──────────────────────────────────────────┐
│  Frontend Displays Result                │
│  ┌────────────────────────────────────┐  │
│  │  - Shows blockhash info            │  │
│  │  - Pre-fills send form             │  │
│  │  - Appends to execution log        │  │
│  │  - Updates UI state                │  │
│  └────────────────────────────────────┘  │
└──────────────────────────────────────────┘
```

## Transaction Flow Diagrams

### Building a Transaction

```
Step 1: User Input
┌────────────────────────────────────────────────┐
│  Build Transaction Form                        │
│  ┌──────────────────────────────────────────┐  │
│  │  Transaction: [base64 string.........    │  │
│  │                                           │  │
│  │  Priority: [Medium ▼]                    │  │
│  │  Tip:      [Medium ▼]                    │  │
│  │                                           │  │
│  │  ☐ Skip simulation                       │  │
│  │  ☐ Skip priority fee                     │  │
│  │                                           │  │
│  │  [Build Transaction]                     │  │
│  └──────────────────────────────────────────┘  │
└────────────────────────────────────────────────┘

Step 2: Validation
┌────────────────────────────────────────────────┐
│  Zod Schema Validation                         │
│  ┌──────────────────────────────────────────┐  │
│  │  ✓ transaction: valid base64             │  │
│  │  ✓ cuPriceRange: 'medium'                │  │
│  │  ✓ jitoTipRange: 'medium'                │  │
│  └──────────────────────────────────────────┘  │
└────────────────────────────────────────────────┘

Step 3: API Request
┌────────────────────────────────────────────────┐
│  POST /api/gateway                             │
│  {                                             │
│    "action": "build",                          │
│    "transaction": "base64...",                 │
│    "options": {                                │
│      "cuPriceRange": "medium",                 │
│      "jitoTipRange": "medium"                  │
│    }                                           │
│  }                                             │
└────────────────────────────────────────────────┘

Step 4: Service Processing
┌────────────────────────────────────────────────┐
│  GatewayService.buildGatewayTransaction()      │
│  ┌──────────────────────────────────────────┐  │
│  │  1. Decode base64 → Transaction object   │  │
│  │  2. Serialize Transaction → base64       │  │
│  │  3. Call GatewayClient                   │  │
│  └──────────────────────────────────────────┘  │
└────────────────────────────────────────────────┘

Step 5: Gateway Processing
┌────────────────────────────────────────────────┐
│  Sanctum Gateway                               │
│  ┌──────────────────────────────────────────┐  │
│  │  1. Analyze transaction                  │  │
│  │     └─> Compute: ~150k CU                │  │
│  │                                         │  │
│  │  2. Calculate priority fee               │  │
│  │     └─> Based on network state           │  │
│  │     └─> Range: medium = 0.00005 SOL      │  │
│  │                                         │  │
│  │  3. Add instructions                     │  │
│  │     └─> ComputeBudgetProgram            │  │
│  │     └─> Tip instruction                  │  │
│  │                                         │  │
│  │  4. Get latest blockhash                 │  │
│  │     └─> blockhash: 'abc123...'          │  │
│  │     └─> valid until: slot 255123456     │  │
│  │                                         │  │
│  │  5. Return enhanced transaction          │  │
│  └──────────────────────────────────────────┘  │
└────────────────────────────────────────────────┘

Step 6: Result Display
┌────────────────────────────────────────────────┐
│  Gateway build result                          │
│  ┌──────────────────────────────────────────┐  │
│  │  ✓ Successfully built                    │  │
│  │                                           │  │
│  │  Blockhash: abc123...                    │  │
│  │  Valid until: height 255123456           │  │
│  │                                           │  │
│  │  Enhanced TX: BRBBdF8mKG...             │  │
│  │                                           │  │
│  │  [Use in Send form ▼]                   │  │
│  └──────────────────────────────────────────┘  │
└────────────────────────────────────────────────┘
```

### Sending a Transaction

```
Step 1: User Input
┌────────────────────────────────────────────────┐
│  Send Transaction Form                         │
│  ┌──────────────────────────────────────────┐  │
│  │  Transaction: [BRBBdF8mKG...           │  │
│  │                                           │  │
│  │  Encoding: [base64 ▼]                    │  │
│  │  Start Slot: [optional]                  │  │
│  │                                           │  │
│  │  [Send Transaction]                      │  │
│  └──────────────────────────────────────────┘  │
└────────────────────────────────────────────────┘

Step 2: Gateway Strategy
┌────────────────────────────────────────────────┐
│  Sanctum Gateway Decision Engine               │
│  ┌──────────────────────────────────────────┐  │
│  │  1. Check network health                 │  │
│  │     └─> RPC latency: 120ms ✓             │  │
│  │     └─> Network congestion: LOW          │  │
│  │                                         │  │
│  │  2. Select delivery methods              │  │
│  │     ├─> RPC: YES (good latency)          │  │
│  │     ├─> Jito: MAYBE (consider tip)       │  │
│  │     └─> Sanctum Sender: NO               │  │
│  │                                         │  │
│  │  3. Choose: RPC + Jito (parallel)        │  │
│  └──────────────────────────────────────────┘  │
└────────────────────────────────────────────────┘

Step 3: Parallel Submission
┌────────────────────────────────────────────────┐
│                    Start                       │
│                      │                         │
│          ┌───────────┴───────────┐            │
│          │                       │            │
│          ▼                       ▼            │
│  ┌───────────────┐      ┌───────────────┐    │
│  │   Path 1:     │      │   Path 2:     │    │
│  │   RPC         │      │   Jito        │    │
│  │               │      │               │    │
│  │  POST to RPC  │      │  POST bundle  │    │
│  │  endpoint     │      │  to Jito      │    │
│  └───────┬───────┘      └───────┬───────┘    │
│          │                       │            │
│          │                       │            │
│          └───────────┬───────────┘            │
│                      ▼                        │
│              First Response Wins              │
│                      │                        │
│                      ▼                        │
│              ┌───────────────┐                │
│              │  Result       │                │
│              │  signature    │                │
│              │  deliveryPath │                │
│              └───────────────┘                │
└────────────────────────────────────────────────┘

Step 4: Result (RPC Wins)
┌────────────────────────────────────────────────┐
│  RPC Response: 150ms                           │
│  ┌──────────────────────────────────────────┐  │
│  │  ✓ Transaction submitted                 │  │
│  │  ✓ Signature: 5x7k...                    │  │
│  │                                         │  │
│  │  Jito bundle cancelled                   │  │
│  │  Jito tip refunded                       │  │
│  └──────────────────────────────────────────┘  │
└────────────────────────────────────────────────┘

Step 5: Result Display
┌────────────────────────────────────────────────┐
│  Gateway send result                           │
│  ┌──────────────────────────────────────────┐  │
│  │  ✓ Successfully sent                     │  │
│  │                                           │  │
│  │  Signature: 5x7kP...                     │  │
│  │  Delivery: RPC                           │  │
│  │                                           │  │
│  │  View on Explorer: [Link]                │  │
│  └──────────────────────────────────────────┘  │
└────────────────────────────────────────────────┘
```

## UI Component Breakdown

### Dashboard Layout

```
┌─────────────────────────────────────────────────────────────────────────┐
│  WarpDrive Gateway Control Center                                       │
│  ┌───────────────────────────────────────────────────────────────────┐  │
│  │  Header                                                            │  │
│  │  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐           │  │
│  │  │ ✓ Shield     │  │ Title        │  │ Badges       │           │  │
│  │  │              │  │              │  │              │           │  │
│  │  │ Reliability  │  │ WarpDrive    │  │ Cluster      │           │  │
│  │  │ Suite        │  │ Gateway      │  │ Gateway URL  │           │  │
│  │  └──────────────┘  └──────────────┘  └──────────────┘           │  │
│  └───────────────────────────────────────────────────────────────────┘  │
│                                                                           │
│  ┌─────────────────────────────────────────────────────────────────────┐ │
│  │  Main Content                                           Side Panel  │ │
│  │  ┌──────────────────────────────┐  ┌────────────────────────────┐  │ │
│  │  │                              │  │                            │  │ │
│  │  │  Build Transaction Section   │  │  Live Telemetry           │  │ │
│  │  │  ┌────────────────────────┐  │  │  ┌──────────────────────┐  │  │ │
│  │  │  │ 📋 Transaction         │  │  │  │ Method   Succ Fails  │  │  │ │
│  │  │  │ [base64................│  │  │  │ build    5    1    6  │  │  │ │
│  │  │  │                       │  │  │  │ send     12    0   12  │  │  │ │
│  │  │  │ Priority: [Medium ▼]  │  │  │  │                      │  │  │ │
│  │  │  │ Tip:      [Medium ▼]  │  │  │  │ [Recent Events ▼]    │  │  │ │
│  │  │  │                       │  │  │  │ • build success 123ms │  │  │ │
│  │  │  │ [Build] [Build&Send]  │  │  │  │ • send success 456ms  │  │  │ │
│  │  │  └────────────────────────┘  │  │  └──────────────────────┘  │  │ │
│  │  │                              │  │                            │  │ │
│  │  │  Send Transaction Section    │  │  Execution Log            │  │ │
│  │  │  ┌────────────────────────┐  │  │  ┌──────────────────────┐  │  │ │
│  │  │  │ 📤 Transaction         │  │  │  │ › Building TX...     │  │  │ │
│  │  │  │ [BRBB................│  │  │  │ › Build successful    │  │  │ │
│  │  │  │                       │  │  │  │ › Sending TX...       │  │  │ │
│  │  │  │ Encoding: [base64▼]   │  │  │  │ › Send successful    │  │  │ │
│  │  │  │                       │  │  │  └──────────────────────┘  │  │ │
│  │  │  │ [Send Transaction]    │  │  │                            │  │ │
│  │  │  └────────────────────────┘  │  │                            │  │ │
│  │  └──────────────────────────────┘  └────────────────────────────┘  │ │
│  └─────────────────────────────────────────────────────────────────────┘ │
└───────────────────────────────────────────────────────────────────────────┘
```

### Section Card Component

```
┌───────────────────────────────────────────────────────┐
│  ┌───────────────────────────────────────────────────┐ │
│  │  Header                                           │ │
│  │  ┌────┐  ┌─────────────────────────────────┐     │ │
│  │  │ 🔧 │  │ Build priority-aware transaction │     │ │
│  │  └────┘  └─────────────────────────────────┘     │ │
│  │                                                   │ │
│  │  Tune compute budget, tip ranges, and            │ │
│  │  simulation behaviour before relaying            │ │
│  └───────────────────────────────────────────────────┘ │
│  ┌───────────────────────────────────────────────────┐ │
│  │                                                   │ │
│  │  [Form content]                                  │ │
│  │                                                   │ │
│  │  [Buttons]                                       │ │
│  │                                                   │ │
│  │  [Result display]                                │ │
│  │                                                   │ │
│  └───────────────────────────────────────────────────┘ │
└───────────────────────────────────────────────────────┘
```

## Data Flow Visualizations

### Metrics Collection Flow

```
┌─────────────────────────────────────────────────────────────┐
│  Request Lifecycle                                           │
│                                                              │
│  ┌────────────────────────────────────────────────────────┐ │
│  │  GatewayClient.request()                               │ │
│  │                                                         │ │
│  │  startedAt = Date.now()        // 1000                 │ │
│  │  ┌─────────────────────────────────────────────────┐   │ │
│  │  │                                                 │   │ │
│  │  │  HTTP POST to Gateway                           │   │ │
│  │  │  ⏱️ Network latency                             │   │ │
│  │  │                                                 │   │ │
│  │  └─────────────────────────────────────────────────┘   │ │
│  │  completedAt = Date.now()      // 1450                 │ │
│  │                                                         │ │
│  │  latency = completedAt - startedAt    // 450ms         │ │
│  └────────────────────────────────────────────────────────┘ │
│                           │                                 │
│                           │ Record                          │
│                           ▼                                 │
│  ┌────────────────────────────────────────────────────────┐ │
│  │  MetricsStore.record()                                 │ │
│  │                                                         │ │
│  │  methodStats['build'].success += 1                     │ │
│  │  methodStats['build'].latencies.push(450)              │ │
│  │                                                         │ │
│  │  events.unshift({                                       │ │
│  │    id: 'evt_123',                                       │ │
│  │    method: 'buildGatewayTransaction',                   │ │
│  │    status: 'success',                                   │ │
│  │    timestamp: 1450,                                     │ │
│  │    latency: 450                                         │ │
│  │  })                                                     │ │
│  └────────────────────────────────────────────────────────┘ │
│                           │                                 │
│                           │ Snapshot                        │
│                           ▼                                 │
│  ┌────────────────────────────────────────────────────────┐ │
│  │  MetricsStore.snapshot()                               │ │
│  │                                                         │ │
│  │  For each method:                                       │ │
│  │    total = success + failure                           │ │
│  │    avgLatency = mean(latencies)                        │ │
│  │    p95Latency = percentile(latencies, 0.95)            │ │
│  │                                                         │ │
│  │  Return:                                               │ │
│  │  {                                                     │ │
│  │    methods: {                                          │ │
│  │      build: { success: 5, total: 6, avg: 423, p95: 567 }│ │
│  │    },                                                   │ │
│  │    recentEvents: [ {...}, {...} ]                     │ │
│  │  }                                                     │ │
│  └────────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────┘
```

### State Management Flow

```
User Input: Paste transaction
     │
     ▼
┌─────────────────┐
│  React State    │
│  ┌─────────────┐│
│  │ buildResult ││ = null
│  │ sendResult  ││ = null
│  │ isBuilding  ││ = false
│  │ logs        ││ = []
│  └─────────────┘│
└────────┬─────────┘
         │
         │ handleBuild()
         ▼
┌─────────────────┐
│  setState       │
│  ┌─────────────┐│
│  │ isBuilding  ││ = true
│  │ logs        ││ = [...logs, 'Building...']
│  └─────────────┘│
└────────┬─────────┘
         │
         │ API call
         ▼
┌─────────────────┐
│  API Response   │
│  {              │
│    transaction, │
│    blockhash    │
│  }              │
└────────┬─────────┘
         │
         │ setState
         ▼
┌─────────────────┐
│  React State    │
│  ┌─────────────┐│
│  │ buildResult ││ = { transaction, blockhash }
│  │ isBuilding  ││ = false
│  │ logs        ││ = [...logs, 'Success']
│  └─────────────┘│
└─────────────────┘
         │
         ▼
   UI Re-renders
   Shows result
```

These diagrams and visualizations should help you understand the WarpDrive Gateway codebase more intuitively. Each diagram corresponds to sections explained in the CODE_EXPLAINED.md document.

