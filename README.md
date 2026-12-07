# Kothar

Kothar is a bilingual English/Arabic storefront and 3D-print workshop for locally made goods and custom print requests. Its component-based client separates shared UI, catalog, cart, account, custom-print, and admin features. The client uses Axios for API requests and React Context for shared session/authentication state. The app includes a MongoDB-backed catalog, customer accounts, checkout requests, inventory, delivery estimates across Syria, order tracking, and an administrator dashboard.

## Requirements

- Node.js 20 or newer
- MongoDB running as a replica set (a single-node replica set is sufficient locally) or a replica-set connection string

## Run locally

1. Install dependencies from the project root:

   ```sh
   npm install
   ```

2. Copy `server/.env.example` to `server/.env`. Set `MONGO_URI` to your MongoDB replica set and replace `JWT_SECRET` and `AI_SERVICE_API_KEY` with unique random secrets of at least 32 characters. Set `OPENROUTER_API_KEY` to a server-only OpenRouter API key; the generator requests OpenRouter's free-model router and never exposes the key to the client. Free-model availability and rate limits may vary. Install the OpenSCAD desktop/CLI application and either put `openscad` on `PATH` or set `OPENSCAD_PATH` to its executable. For a local MongoDB server, configure `replication.replSetName: rs0`, initiate the single-node replica set once with `rs.initiate()`, then use the example URI. MongoDB transactions are required for safe checkout; checkout fails closed on a standalone server. Add the administrator account email to `ADMIN_EMAILS`; that account must register with the same email to manage the store.

3. Optional: set `AI_SERVICE_API_KEY` in the Python service terminal to the same secret used by the API, then start the analysis service to enable the rule-based printability check for uploaded files. Generate a shared value locally (for example, `python -c "import secrets; print(secrets.token_urlsafe(32))"`); do not commit or expose it in the browser app. The storefront, checkout, orders, and custom design requests do not depend on this service:

   ```powershell
   py -3 -m venv ai-service\.venv
   .\ai-service\.venv\Scripts\python.exe -m pip install -r ai-service\requirements.txt
   $env:AI_SERVICE_API_KEY="same-value-as-server-env"
   .\ai-service\.venv\Scripts\python.exe -m uvicorn app.main:app --app-dir ai-service --host 127.0.0.1 --port 8000 --reload
   ```

   If `py -3` selects an unavailable Python installation, use `python -m venv ai-service\.venv` instead. Keep the service bound to `127.0.0.1` unless it is deployed behind a trusted network boundary. `POST /analyze` requires the shared `X-Service-Key`; `/health` is public. Analysis concurrency is limited to two requests per process by default; set `MAX_CONCURRENT_ANALYSES` to a positive integer to change it.

   To check another printer size, set `PRINTER_BUILD_VOLUME_MM` in that terminal before launching Uvicorn. For example, PowerShell: `$env:PRINTER_BUILD_VOLUME_MM="180,180,180"`. The default assumed build volume is `220,220,250` mm.

4. In another terminal, start the API and the Vite development server:

   ```sh
   npm run dev
   ```

5. Open <http://localhost:5173> to browse the store. Customers can add products to a bag and submit an order request using cash on delivery, Sham Cash, or bank transfer. Sign in to check out, track/cancel pending orders, or request a custom 3D print. The API runs at <http://localhost:4000>.

The first launch inserts a 15-item bilingual sample catalog into MongoDB. Its prices and stock counts are fictional estimates, not verified Syrian market values. Update them in **Admin → Products** before accepting real orders. The storefront currently uses original inline SVG illustrations; the sample JPG image paths are not included in the project, and the admin form does not upload photos. Replace the illustrations when real product images are available. The administrator dashboard also manages order/payment statuses and customer accounts.

Checkout records orders and reserves stock in a MongoDB transaction; it does not collect payment or send a payment to Sham Cash/a bank. A MongoDB replica set is required, including for local checkout. Confirm payment with the customer offline, then update the payment status in **Admin → Orders**. Add real payment-provider integrations only after credentials and provider instructions are available.

Delivery-fee defaults are starter estimates. Set `DELIVERY_FEE_LATAKIA_SYP` and `DELIVERY_FEE_OTHER_SYP` in `server/.env` to current whole-SYP fees. Pickup is free. The checkout shows 1–2 day local and 2–5 day inter-governorate estimates; replace these with confirmed service times before launch.

If you use MongoDB Atlas and the API reports a connection error, open **Security → Network Access** in Atlas and add your current public IP address. Also make sure the database user in `MONGO_URI` exists and its password is URL-encoded if it contains reserved URL characters. Do not leave access open to all IP addresses. The API prints a short connection error after 10 seconds when MongoDB cannot be reached.

The production client sets `VITE_API_URL=https://threedprintsy-server.onrender.com/api` in `client/.env.production`; Vite embeds this public API URL at build time. For a different deployment, set `VITE_API_URL` in the frontend hosting service and rebuild. Set the API service's `CLIENT_ORIGIN` to the exact deployed frontend origin (scheme and host only, no `/api` path). `CLIENT_ORIGIN` is a comma-separated allowlist of browser origins; the local example allows both `http://localhost:5173` and `http://127.0.0.1:5173`. Authentication uses an HttpOnly, SameSite session cookie rather than browser-readable JWT storage; configure `AUTH_COOKIE_SAME_SITE=none` only when client and API are on different sites and HTTPS is enabled. `VITE_API_URL` is not a secret; never put API keys or database credentials in client environment variables.

### OctoPrint status

Add the administrator account email and printer connections to `server/.env`:

```dotenv
ADMIN_EMAILS=admin@example.com
OCTOPRINT_PRINTERS=[{"id":"fdm-1","name":"FDM 1","url":"http://192.168.1.50","apiKey":"YOUR_OCTOPRINT_API_KEY"},{"id":"fdm-2","name":"FDM 2","url":"http://192.168.1.51","apiKey":"YOUR_SECOND_OCTOPRINT_API_KEY"}]
```

Use unique IDs containing letters, numbers, hyphens, or underscores. Each printer URL is its OctoPrint server address; add additional printer objects as needed. Keep these private addresses and API keys in the server environment only—never in client environment variables or source control. Restart the server after editing the configuration. The configured administrator must sign in again to receive the administrator dashboard flag.

The printer dashboard polls every 10 seconds and displays connection state, job progress, and available temperatures. Its read-only endpoint is `GET /api/admin/printers`; it requires an administrator session cookie. This milestone does not start, pause, or cancel printer jobs.

Run the printer status unit tests with `npm test -w server`.

Run the printability checker unit tests with:

```powershell
.\ai-service\.venv\Scripts\python.exe -m unittest discover -s ai-service -p "test_*.py" -v
```

## Included in this milestone

- JWT sign-up/sign-in with hashed passwords and HttpOnly cookie-authenticated API routes.
- Private STL/OBJ upload (25 MB and 500,000-triangle limits), bounded mesh preflight checks, and account-scoped file delivery.
- Server-side OpenRouter CAD planning with strict geometry validation, trusted OpenSCAD compilation, stored model metadata, interactive preview, and an automatic printability report when the Python service is available.
- Interactive STL/OBJ preview in Three.js.
- Create/list orders with material, color, quantity, post-processing, and notes; customers may cancel pending orders.
- Administrator-only, read-only OctoPrint status dashboard for configured printers.
- A separate Python/FastAPI service for first-pass STL/OBJ mesh checks, connected to the authenticated model-analysis API.
- Orders are stored for review; the app intentionally does not fabricate a quote before the planned slicing/AI estimator exists.

The first-pass analysis reports mesh closure, face winding, degenerate faces, disconnected components, dimensions/build-volume fit, and potential overhang area for the uploaded orientation. Results are saved with the model. It does not measure local wall thickness, simulate slicing, predict print success, or verify STL/OBJ units. Configure the assumed printer bounds in the Python service environment with `PRINTER_BUILD_VOLUME_MM` (three comma-separated dimensions, defaults to `220,220,250`). Other rule thresholds are configurable with `MAX_OVERHANG_ANGLE_DEGREES` and `MIN_OVERALL_DIMENSION_MM`; the latter flags a small overall bounding-box dimension, not an individual thin wall.

The AI 3D generator converts descriptions into bounded CAD trees built from cubes, cylinders, spheres, boolean operations, and transforms. The backend validates every node and compiles only those approved operations into OpenSCAD; AI-produced source code is never executed. This supports many simple mechanical and household shapes, but not every possible organic or intricate model. Generated STLs are saved with the user's models and passed to the existing Python printability service.

Uploads are stored under `UPLOAD_DIR` (default `uploads`). Render filesystems are ephemeral by default, so attach a persistent disk mounted at `/app/uploads` to the Docker backend and keep `UPLOAD_DIR=uploads`, or use private object storage. Without persistent storage, model records can remain in MongoDB after their STL files disappear during a restart or deploy. The store supports configurable payment methods in the backend registry, but payments are manual/offline in this milestone. It does not include a payment gateway, trained AI models, shipping-provider integration, or printer dispatch.

## API overview

All routes are prefixed with `/api`.

| Method | Route | Access | Purpose |
| --- | --- | --- | --- |
| `POST` | `/auth/register` | Public | Create an account |
| `POST` | `/auth/login` | Public | Sign in |
| `GET` | `/auth/me` | HttpOnly session cookie | Get the current account |
| `POST` | `/auth/logout` | Public | Clear the session cookie |
| `GET` | `/models` | HttpOnly session cookie | List the current account's models |
| `POST` | `/models` | HttpOnly session cookie | Upload a model in multipart field `model` |
| `POST` | `/models/generate` | HttpOnly session cookie | Generate and store a validated CAD STL using OpenRouter and OpenSCAD |
| `GET` | `/models/:id/file` | HttpOnly session cookie | Retrieve an owned model for preview |
| `POST` | `/models/:id/analyze` | HttpOnly session cookie | Analyze an owned model using the Python service |
| `GET` | `/orders` | HttpOnly session cookie | List the current account's orders |
| `POST` | `/orders` | HttpOnly session cookie | Request a print from an uploaded 3D model |
| `POST` | `/orders/custom-design` | HttpOnly session cookie | Request a custom design without an existing 3D file |
| `POST` | `/orders/checkout` | HttpOnly session cookie | Submit a store order request |
| `PATCH` | `/orders/:id/cancel` | HttpOnly session cookie | Cancel a pending order |
| `GET` | `/products` | Public | Browse active products |
| `GET` | `/store/options` | Public | Get payment and delivery options |
| `GET` | `/admin/store/products` | Administrator | Manage products and stock |
| `GET` | `/admin/store/orders` | Administrator | Review and update orders |
| `GET` | `/admin/store/customers` | Administrator | View customer accounts |
