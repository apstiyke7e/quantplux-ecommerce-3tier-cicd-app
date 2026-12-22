# Quantplux

A polished, three-tier commerce dashboard and storefront for thoughtful everyday goods. The React app covers the product catalog, shopping bag and checkout, order fulfillment, inventory adjustments, and a live store overview. The Node.js REST API persists products, stock, orders, and order items in PostgreSQL.

## Run locally with Docker Compose

Requirements: Docker Desktop with Compose v2.

```powershell
Copy-Item .env.example .env
# Edit .env and replace POSTGRES_PASSWORD with a long, URL-safe random value.
docker compose up --build
```

Visit [http://localhost:8080](http://localhost:8080). Compose starts PostgreSQL, waits for its health check, initializes the schema and sample catalog, then starts the API and web app. Product/order/inventory data persists in the `postgres_data` volume. To stop the app, run `docker compose down`; to also permanently remove the local database volume, run `docker compose down -v`.

## Run without containers

Requirements: Node.js 22+, npm, and a PostgreSQL database.

1. Create a database and set `DATABASE_URL` to its PostgreSQL connection string.
2. Install dependencies: `npm install`
3. Start the API and Vite dev server: `npm run dev`
4. Visit [http://localhost:5173](http://localhost:5173). The Vite server proxies `/api` to `http://localhost:3000`.

Useful commands: `npm run build` builds the React app, and `npm test` runs the REST API validation tests.

## REST API

The browser accesses the API through the web server's `/api` reverse proxy.

| Method | Route | Purpose |
| --- | --- | --- |
| `GET` | `/api/health` | API and database health |
| `GET` | `/api/products` | Product catalog; optional `category` and `search` query parameters |
| `GET` | `/api/inventory` | Inventory levels and stock status |
| `PATCH` | `/api/inventory/:id` | Set a product's stock to a non-negative whole number |
| `GET` | `/api/orders` | Recent orders and line items |
| `POST` | `/api/orders` | Place an order; locks stock rows and decrements stock transactionally |
| `PATCH` | `/api/orders/:id/status` | Update fulfillment status |
| `GET` | `/api/dashboard` | Store totals and recent order summary |

The database schema is initialized by the API on startup and seeds the sample catalog only when the products table is empty.

## Docker images and GitHub Actions

The workflow in `.github/workflows/cicd.yml` runs API validation tests and a production frontend build in parallel on pull requests and pushes to `main`. A successful push to `main` publishes immutable commit-SHA tags and `latest` tags for:

- `apstiyke72/quantplux-store-api`
- `apstiyke72/quantplux-store-web`

Create those repositories under the Docker Hub account `apstiyke72` and make them public so the EC2 host can pull without registry credentials. Add these repository Actions secrets:

| Secret | Value |
| --- | --- |
| `DOCKERHUB_USERNAME` | `apstiyke72` |
| `DOCKERHUB_TOKEN` | Docker Hub access token with read/write access |
| `AWS_EC2_HOST` | Public DNS name or IP of the EC2 instance |
| `AWS_EC2_USER` | SSH user for the EC2 AMI (for example `ubuntu` or `ec2-user`) |
| `AWS_EC2_SSH_KEY` | Private SSH key for that instance |
| `AWS_APP_ENV` | Multiline environment file content described below |

`AWS_APP_ENV` should contain at least:

```dotenv
POSTGRES_DB=quantplux
POSTGRES_USER=quantplux
POSTGRES_PASSWORD=e4078b49afc2516682727c6bb9287237a66cd41b72640f63
WEB_PORT=80
```

Paste only the variable lines into the secret value—without code fences or labels. Use `KEY=value` exactly, with no spaces around `=`.

The deployment job uploads `docker-compose.prod.yml`, writes the secret environment file on the host, and updates the containers using the commit-SHA image tag. Prepare an Ubuntu 24.04 or Amazon Linux EC2 instance with Docker Engine and the Docker Compose v2 plugin installed. Allow inbound TCP 80 from intended visitors and SSH (TCP 22) only from trusted deployment IPs. The app listens on HTTP; configure TLS and a domain/reverse proxy before handling real customer traffic. Keep PostgreSQL private (it is not published to the host).

## Production considerations

This is a functional commerce dashboard starter, not a payment processor. Checkout creates an order but does not collect payment. The sample management API and dashboard do not include user authentication or authorization; add identity, role-based access control, and operational security controls before exposing management actions to untrusted users or using real customer data. For production deployments, also use managed PostgreSQL with backups, HTTPS, secret rotation, and monitoring.
