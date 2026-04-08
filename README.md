# Savory Table

Savory Table is a Node.js restaurant application prepared for a production-style AWS deployment on EKS with GitHub Actions CI/CD, Prometheus/Grafana monitoring, and **Amazon RDS MySQL** as the database.

## What is in this repo

- `app.js`: main HTTP server
- `config/`: environment configuration
- `db/`: MySQL connection, schema, and repositories
- `scripts/init-db.js`: schema bootstrap script
- `k8s/`: Kubernetes manifests for EKS deployment
- `.github/workflows/deploy.yml`: GitHub Actions CI/CD pipeline
- `terraform/`: AWS infrastructure as code for VPC, EKS, ECR, and RDS MySQL
- `docs/architecture.md`: architecture and flow overview

## Local setup

1. Install Node.js.
2. Install MySQL locally or point to an existing MySQL instance.
3. Copy `.env.example` to `.env` and set your database values.
4. Install dependencies:

```bash
npm install
```

5. Initialize the database schema:

```bash
npm run db:init
```

6. Start the app:

```bash
npm start
```

## Environment variables

Use these values for local development or container deployment:

- `PORT`
- `APP_NAME`
- `SESSION_COOKIE_NAME`
- `SESSION_TTL_SECONDS`
- `DB_HOST`
- `DB_PORT`
- `DB_NAME`
- `DB_USER`
- `DB_PASSWORD`
- `DB_CONNECTION_LIMIT`

## Kubernetes deployment

The `k8s/` directory includes:

- `configmap.yaml`
- `deployment.yaml`
- `service.yaml`
- `ingress.yaml`
- `secret-template.yaml`

Before deploying to EKS:

1. Build and push the image to ECR.
2. Replace the ingress host in `k8s/ingress.yaml`.
3. Create the application secret with real RDS credentials.
4. Apply the manifests to the target namespace.

## CI/CD

The GitHub Actions workflow expects these repository secrets:

- `AWS_GITHUB_ACTIONS_ROLE_ARN`
- `DB_HOST`
- `DB_USER`
- `DB_PASSWORD`

It will:

1. Build the Docker image.
2. Push it to Amazon ECR.
3. Update kubeconfig for EKS.
4. Apply Kubernetes resources.
5. Roll out the latest deployment.

## Terraform

The `terraform/` directory provisions:

- VPC
- public and private subnets
- NAT gateway
- EKS cluster and managed node group
- ECR repository
- RDS MySQL instance

Example usage:

```bash
cd terraform
terraform init
terraform plan -var="db_password=change-me"
terraform apply -var="db_password=change-me"
```

## Monitoring

The app exposes:

- `/health` for readiness and liveness checks
- `/metrics` for Prometheus scraping

Use Prometheus and Grafana in the cluster to visualize service health, request volume, and deployment behavior.
