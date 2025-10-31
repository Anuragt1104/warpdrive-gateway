# WarpDrive Gateway Setup Guide

This guide will help you get WarpDrive Gateway running from scratch, even if you're new to Next.js or Solana development.

## Prerequisites

Before you begin, ensure you have the following installed on your system:

### Required Software

**Node.js 18 or Higher**

Check if you have Node.js installed:
```bash
node --version
```

If you don't have Node.js or your version is too old:

**On macOS:**
```bash
brew install node
```

**On Ubuntu/Debian:**
```bash
curl -fsSL https://deb.nodesource.com/setup_18.x | sudo -E bash -
sudo apt-get install -y nodejs
```

**On Windows:**
Download and run the installer from [nodejs.org](https://nodejs.org)

**npm (comes with Node.js)**

Verify npm is installed:
```bash
npm --version
```

### Required Accounts

**Sanctum Gateway API Key**

You need a Gateway API key to use Sanctum Gateway. If you don't have one:

1. Visit the Sanctum website or documentation
2. Sign up for an account
3. Navigate to your API keys section
4. Generate a new API key
5. Save the key securely

The API key looks like: `sk_live_abc123...`

### Optional but Recommended

**Git**

For cloning the repository:
```bash
git --version
```

If not installed:
```bash
# macOS
brew install git

# Ubuntu/Debian
sudo apt install git

# Windows: Download from git-scm.com
```

**Code Editor**

Recommended: Visual Studio Code with extensions:
- ESLint
- Prettier
- TypeScript

## Installation Steps

### Step 1: Clone the Repository

```bash
git clone https://github.com/yourusername/warpdrive-gateway.git
```

If you don't have Git, download the repository as a ZIP file and extract it.

### Step 2: Navigate to Project Directory

```bash
cd warpdrive-gateway
```

### Step 3: Install Dependencies

This downloads all required packages (Next.js, React, Solana libraries, etc.):

```bash
npm install
```

This may take a few minutes. You'll see a progress bar as packages are downloaded.

**Common Issues:**

- **Permission errors**: Use `sudo npm install` (Linux) or run terminal as administrator (Windows)
- **Network timeouts**: Check your internet connection, or configure npm to use a different registry
- **Package conflicts**: Delete `node_modules` and `package-lock.json`, then run `npm install` again

### Step 4: Create Environment File

Create a `.env` file in the project root:

```bash
# On macOS/Linux
touch .env

# On Windows
type nul > .env
```

### Step 5: Configure Environment Variables

Edit `.env` with your text editor and add the following:

```env
# Required: Your Sanctum Gateway API key
GATEWAY_API_KEY=sk_live_your_api_key_here

# Optional: Gateway base URL (defaults to https://tpg.sanctum.so)
GATEWAY_BASE_URL=https://tpg.sanctum.so

# Optional: Solana cluster (devnet for testing, mainnet for production)
SOLANA_CLUSTER=devnet

# Optional: Custom RPC endpoint
# Leave empty to use defaults: https://api.mainnet-beta.solana.com (mainnet)
# or https://api.devnet.solana.com (devnet)
RPC_ENDPOINT=

# Optional: Public-facing configuration for the UI
NEXT_PUBLIC_SOLANA_CLUSTER=devnet
NEXT_PUBLIC_GATEWAY_BASE_URL=https://tpg.sanctum.so
```

**Important**: Replace `sk_live_your_api_key_here` with your actual Gateway API key.

**Environment Variable Explanations:**

- `GATEWAY_API_KEY`: Your authentication key for Gateway API calls. Never commit this to version control.
- `GATEWAY_BASE_URL`: The base URL for Gateway API. Usually left as default.
- `SOLANA_CLUSTER`: Which Solana network to use. Use `devnet` for testing, `mainnet` for production.
- `RPC_ENDPOINT`: Optional custom RPC endpoint. If empty, uses Solana's public RPCs.
- `NEXT_PUBLIC_*`: These variables are safe to expose to the browser and are used in the UI.

### Step 6: Verify Installation

Run the type checker to ensure everything is configured correctly:

```bash
npm run typecheck
```

You should see no errors. If there are errors, check the "Common Issues" section below.

### Step 7: Start the Development Server

```bash
npm run dev
```

You should see:
```
> warpdrive-gateway@0.1.0 dev
> next dev --turbopack

  ▲ Next.js 15.5.6
  - Local:        http://localhost:3000

 ✓ Ready in 2.3s
```

### Step 8: Open in Browser

Navigate to [http://localhost:3000](http://localhost:3000)

You should see the WarpDrive Gateway dashboard with:
- Header showing your Solana cluster
- Build transaction section
- Send transaction section
- Live telemetry panel
- Execution log

**Congratulations!** Your installation is complete.

## Verifying Your Setup

### Test the Connection

The dashboard should display:
- Your Solana cluster (devnet or mainnet)
- Gateway base URL
- No errors in the browser console

To test the connection:
1. Get a test transaction from your Solana application
2. Paste it into the "Build transaction" field
3. Click "Build transaction"
4. Check the execution log for success messages

### Run Tests

Verify the code is working correctly:

```bash
npm test
```

You should see test results like:
```
✓ src/lib/gateway/__tests__/client.test.ts
✓ src/lib/observability/__tests__/metrics.test.ts

Test Files  2 passed (2)
     Tests  13 passed (13)
```

## Common Issues and Solutions

### Issue: "GATEWAY_API_KEY is not configured"

**Solution**: Make sure your `.env` file has a `GATEWAY_API_KEY` entry with a valid key.

**Check**:
```bash
cat .env | grep GATEWAY_API_KEY
```

Should show:
```
GATEWAY_API_KEY=sk_live_...
```

### Issue: "Module not found" errors

**Solution**: Dependencies may not be installed correctly.

**Fix**:
```bash
rm -rf node_modules package-lock.json
npm install
```

### Issue: Port 3000 already in use

**Solution**: Another application is using port 3000.

**Fix**: Use a different port:
```bash
PORT=3001 npm run dev
```

Then open [http://localhost:3001](http://localhost:3001)

### Issue: TypeScript compilation errors

**Solution**: The code may be out of sync.

**Fix**:
```bash
npm run typecheck
```

Look for specific errors and fix them, or reinstall dependencies.

### Issue: "Failed to fetch" errors in browser

**Solution**: The development server may not be running, or there's a network issue.

**Fix**:
1. Check that `npm run dev` is still running
2. Check your browser console for detailed errors
3. Verify your API key is valid

### Issue: Metrics not updating

**Solution**: This is normal if you haven't made any requests yet.

**Fix**: Make a test request (build or send a transaction) to generate metrics.

## Production Deployment

### Building for Production

Generate optimized production build:

```bash
npm run build
```

This creates a `.next` directory with optimized files.

### Starting Production Server

```bash
npm start
```

The production server runs on port 3000 by default.

### Environment Variables in Production

Make sure to set environment variables in your hosting platform:

**Vercel**:
1. Go to project settings
2. Navigate to "Environment Variables"
3. Add each variable from your `.env` file
4. Redeploy

**Other Platforms**:
Configure environment variables according to your platform's documentation.

### Security Checklist

Before deploying to production:

- [ ] API key is stored securely (not in code)
- [ ] `.env` file is in `.gitignore`
- [ ] Production cluster is set to `mainnet`
- [ ] HTTPS is enabled
- [ ] Error messages don't expose sensitive information

## Advanced Configuration

### Using a Custom RPC Endpoint

If you want to use a different Solana RPC provider (for better performance or reliability):

```env
RPC_ENDPOINT=https://your-custom-rpc.com
```

**Popular RPC Providers**:
- QuickNode
- Alchemy
- Helius
- Triton

### Switching Between Networks

**For Development**:
```env
SOLANA_CLUSTER=devnet
NEXT_PUBLIC_SOLANA_CLUSTER=devnet
```

**For Production**:
```env
SOLANA_CLUSTER=mainnet
NEXT_PUBLIC_SOLANA_CLUSTER=mainnet
```

### Custom Gateway Endpoint

If you're using a custom Gateway instance:

```env
GATEWAY_BASE_URL=https://your-custom-gateway.com
NEXT_PUBLIC_GATEWAY_BASE_URL=https://your-custom-gateway.com
```

## Development Workflow

### Typical Development Session

1. Start the development server: `npm run dev`
2. Make code changes
3. See changes reflected automatically (hot reload)
4. Run tests: `npm test` or `npm run test:watch`
5. Check types: `npm run typecheck`
6. Fix linting: `npm run lint`

### File Watchers

The development server watches for file changes and reloads automatically. No need to restart manually.

### Testing in Development

Use `devnet` for all testing to avoid spending real SOL:
```env
SOLANA_CLUSTER=devnet
```

You can get devnet SOL from faucets.

### Debugging

**Browser Console**:
- Open developer tools (F12)
- Check Console tab for errors
- Check Network tab for API requests

**Server Logs**:
Check the terminal where `npm run dev` is running for server-side logs.

## Getting Help

If you encounter issues not covered here:

1. Check the main README for more information
2. Review the architecture documentation
3. Check browser console for detailed errors
4. Review Gateway API documentation
5. Open an issue on GitHub

## Next Steps

Now that you have WarpDrive Gateway running:

1. **Read the README** for an overview of features
2. **Explore the dashboard** and try building/sending transactions
3. **Read the architecture docs** to understand how it works
4. **Check out the code** to see how Gateway integration works
5. **Run tests** to see examples of Gateway usage

## Additional Resources

- [Next.js Documentation](https://nextjs.org/docs)
- [React Documentation](https://react.dev)
- [Solana Web3.js Documentation](https://solana-labs.github.io/solana-web3.js/)
- [TypeScript Documentation](https://www.typescriptlang.org/docs/)
- [Sanctum Documentation](https://docs.sanctum.so)

Good luck building with WarpDrive Gateway!

