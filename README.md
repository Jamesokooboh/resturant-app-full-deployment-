# Savory Table

A Node.js restaurant application built for a genuine production-style AWS deployment — not just a demo app, but the full path from code to cluster: Terraform-provisioned infrastructure, containerized deployment on EKS, GitHub Actions CI/CD, Amazon RDS MySQL, and Prometheus/Grafana monitoring.

**Stack:** Node.js · MySQL (Amazon RDS) · Docker · Kubernetes (EKS) · Terraform · GitHub Actions · Prometheus/Grafana

## Architecture

```
                         ┌─────────────────────────┐
                         │   GitHub Actions CI/CD   │
                         │  build → push → rollout  │
                         └────────────┬─────────────┘
                                      │
                                      v
                          ┌───────────────────┐
                          │   Amazon ECR       │
                          └─────────┬─────────┘
                                    │ image pull
                                    v
   Client ──> Ingress ──> Service ──> Deployment (Node.js app.js)
                                              │
                                              v
                                   Amazon RDS MySQL (private subnet)

   Provisioned by Terraform: VPC · public/private subnets · NAT gateway
                              EKS cluster + node group · ECR · RDS MySQL

   Observability: /health and /metrics ──> Prometheus ──> Grafana
```

## Repository layout

```
.
├── app.js                   # Main HTTP server
├── config/                  # Environment configuration
├── db/                      # MySQL connection, schema, repositories
├── scripts/
│   └── init-db.js           # Schema bootstrap script
├── k8s/                     # Kubernetes manifests
│   ├── configmap.yaml
│   ├── deployment.yaml
│   ├── service.yaml
│   ├── ingress.yaml
│   └── secret-template.yaml
├── terraform/                # AWS infrastructure (VPC, EKS, ECR, RDS)
├── docs/
│   └── architecture.md      # Architecture and flow overview
└── .github/workflows/
    └── deploy.yml            # CI/CD pipeline
```

## Local setup

```bash
# 1. Install Node.js and have MySQL running locally (or point to an existing instance)
# 2. Configure environment
cp .env.example .env    # then fill in your database values

# 3. Install dependencies
npm install

# 4. Initialize the database schema
npm run db:init

# 5. Start the app
npm start
```

## Environment variables

| Variable | Purpose |
|---|---|
| `PORT` | Port the app listens on |
| `APP_NAME` | Application name |
| `SESSION_COOKIE_NAME` | Name of the session cookie |
| `SESSION_TTL_SECONDS` | Session time-to-live, in seconds |
| `DB_HOST` | MySQL host |
| `DB_PORT` | MySQL port |
| `DB_NAME` | Database name |
| `DB_USER` | Database user |
| `DB_PASSWORD` | Database password |
| `DB_CONNECTION_LIMIT` | Max size of the MySQL connection pool |

## Deployment

Deployment happens in three stages: provision infrastructure, ship the container, then let CI/CD take over for every push after that.

### 1. Provision infrastructure (Terraform)

The `terraform/` directory provisions the full AWS footprint: VPC with public/private subnets, NAT gateway, EKS cluster and managed node group, ECR repository, and the RDS MySQL instance.

```bash
cd terraform
terraform init
terraform plan -var="db_password=change-me"
terraform apply -var="db_password=change-me"
```

### 2. First deploy to EKS

```bash
# Build and push the image to the ECR repo created by Terraform
docker build -t <ecr-repo-uri>:latest .
docker push <ecr-repo-uri>:latest
```

Then, before applying manifests:
1. Replace the ingress host in `k8s/ingress.yaml`
2. Create the application secret with real RDS credentials (see `k8s/secret-template.yaml`)
3. Apply the manifests to the target namespace

### 3. CI/CD (GitHub Actions)

From then on, `.github/workflows/deploy.yml` handles it: build the Docker image, push to ECR, update the EKS kubeconfig, apply the Kubernetes manifests, and roll out the new deployment.

Required repository secrets:

| Secret | Purpose |
|---|---|
| `AWS_GITHUB_ACTIONS_ROLE_ARN` | IAM role the workflow assumes to deploy |
| `DB_HOST` | RDS endpoint |
| `DB_USER` | Database user |
| `DB_PASSWORD` | Database password |

## Monitoring

The app exposes `/health` for readiness/liveness checks and `/metrics` for Prometheus scraping. Point Prometheus and Grafana at the cluster to visualize service health, request volume, and deployment behavior over time.
