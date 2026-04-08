# Production-Ready Cloud-Native Architecture

## 1. Target Architecture

This application is designed to run as a containerized Node.js workload on Amazon EKS with Amazon RDS MySQL as the system of record.

### Core components

- **Frontend/Web app**: Node.js server renders the restaurant UI and handles guest workflows.
- **Database**: Amazon RDS for MySQL stores users and reservations.
- **Container registry**: Amazon ECR stores versioned container images.
- **Orchestration**: Amazon EKS runs the application as replicated pods.
- **Ingress**: AWS Load Balancer Controller provisions an internet-facing ALB for Kubernetes ingress.
- **CI/CD**: GitHub Actions builds, pushes, and deploys on changes to `main`.
- **Monitoring**: Prometheus scrapes `/metrics` and Grafana visualizes application and cluster health.
- **Logs**: Container logs flow to CloudWatch through the EKS logging stack.

## 2. Request Flow

1. A guest visits the public ALB DNS name or mapped domain.
2. The ALB routes traffic to the Kubernetes ingress.
3. The ingress routes requests to the `restaurant-app` service.
4. Kubernetes forwards traffic to healthy `restaurant-app` pods.
5. The Node.js application reads and writes guest data in RDS MySQL.

## 3. CI/CD Flow

1. A push to `main` triggers GitHub Actions.
2. The pipeline builds a Docker image.
3. The image is pushed to Amazon ECR.
4. The pipeline updates Kubernetes manifests and deploys the new image to EKS.
5. Kubernetes rolls the deployment and waits for readiness checks to pass.

## 4. Monitoring Flow

- **Health checks**: Kubernetes probes use `/health`.
- **Metrics**: Prometheus scrapes `/metrics`.
- **Dashboards**: Grafana displays request counts, pod health, and latency trends.
- **Logs**: CloudWatch captures application and infrastructure logs for investigation.

## 5. Security Baseline

- Store database credentials in Kubernetes secrets or integrate External Secrets with AWS Secrets Manager.
- Keep RDS in private subnets.
- Allow MySQL access only from EKS node security groups.
- Use IAM roles for GitHub Actions and cluster components.
- Add TLS termination at the ALB and manage certificates with AWS Certificate Manager.

## 6. Recommended Next Hardening

- Replace in-memory sessions with Redis or signed stateless sessions.
- Add structured logging and real application metrics.
- Use the AWS Load Balancer Controller and Prometheus stack via Helm.
- Add Horizontal Pod Autoscaler.
- Move Kubernetes secrets to AWS Secrets Manager with IRSA.

## 7. Architecture Diagram

```mermaid
flowchart LR
    U["Users / Browsers"] --> ALB["AWS ALB Ingress"]
    ALB --> SVC["Kubernetes Service"]
    SVC --> POD1["Restaurant App Pod"]
    SVC --> POD2["Restaurant App Pod"]
    POD1 --> RDS["Amazon RDS MySQL"]
    POD2 --> RDS
    GH["GitHub Actions"] --> ECR["Amazon ECR"]
    GH --> EKS["Amazon EKS"]
    EKS --> POD1
    EKS --> POD2
    PROM["Prometheus"] --> POD1
    PROM --> POD2
    GRAF["Grafana"] --> PROM
    CW["CloudWatch Logs"] --> EKS
```
