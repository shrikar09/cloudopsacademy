# CloudOps Academy

A cloud engineering learning platform and an AWS deployment reference implementation. The application supports an original course catalogue, username-based registration, sign-in, enrolments and lesson-completion tracking. This is a portfolio demonstration, not an accredited learning service; the courses contain outlines rather than full instructional materials.

**[Open the live Vercel demo](https://cloudopsacademy.vercel.app/)** · [GitHub Actions](https://github.com/shrikar09/cloudopsacademy/actions)

**[Animated project walkthrough](docs/videos/README.md)** · **[Live reliability evidence](docs/live-reliability.md)**

The public demo uses browser-local progress, while the full Node.js/MongoDB application is available for local development. The AWS infrastructure is a reference implementation and has not been provisioned.

## Run locally

Requires Node.js 22+. The default demonstration uses in-memory storage; no AWS account or database is required.

```bash
npm run check
npm test
npm start
```

Open http://localhost:8080. Use a throwaway username and unique demo password. Data resets when the demo process restarts. Do not use real personal data or passwords reused elsewhere.

## Zero-cost distributed demo

If Docker Desktop or Docker Engine with Compose is already installed, run the three services, a local MongoDB database and a reverse proxy without any cloud resources:

```bash
docker compose up --build -d
# Open http://localhost:8080
docker compose logs -f
# Stop containers (preserves local progress):
docker compose down
```

Only the loopback gateway is published. The local MongoDB container is intentionally isolated and unauthenticated for disposable development data. Never expose this Compose stack to the public internet. AWS billing is not involved. The compose configuration is supplied as a local development alternative to EKS; the full distributed stack needs a Docker-capable environment to run.

### Local Compose request flow

```mermaid
flowchart TD
  Browser["Browser on localhost:8080"] --> Gateway["Nginx serves the frontend at /"]
  Gateway -->|/api/auth/| Auth["Authentication service"]
  Gateway -->|/api/courses| Catalogue["Catalogue service"]
  Gateway -->|/api/enrolments| Enrolment["Enrolment service"]
  Auth --> Mongo["MongoDB with a named volume"]
  Catalogue --> Mongo
  Enrolment --> Mongo
```

Nginx is the only service with a published host port. The three APIs share MongoDB on the Compose network, and the named volume retains demo progress across container restarts.

## Free Vercel portfolio demo

A static build is configured for Vercel Hobby hosting. Run `npm run build:demo` to generate `dist/`. The Vercel build serves the original responsive catalogue and lesson tracker, with password-free demo profiles and local browser storage. This mode deliberately does not simulate server-side authentication or deploy the AWS backend; the Node.js, MongoDB, Docker and Kubernetes implementation remains available in the repository. It is intended for personal portfolio use only.

## Architecture

```mermaid
flowchart LR
  U[Browser] --> CF[CloudFront]
  CF -->|static files| S3[Private S3 origin]
  CF -->|/api/* no cache| ALB[HTTPS application load balancer]
  ALB --> AUTH[Authentication service]
  ALB --> CAT[Catalogue service]
  ALB --> ENR[Enrolment service]
  subgraph EKS[Amazon EKS private node groups]
    AUTH
    CAT
    ENR
  end
  AUTH --> DB[(MongoDB Atlas)]
  CAT --> DB
  ENR --> DB
  G[GitHub] --> J[Jenkins controller on EC2]
  J --> ECS[On-demand ECS Fargate agents]
  ECS --> TF[Terraform plan and approved apply]
  TF --> EKS
  TF --> S3
  ECS --> S3
  G --> CI[GitHub Actions tests and image scan]
  CI -. release image .-> ECR[Amazon ECR]
  ECR --> EKS
```

The single application image has three separately deployable roles: authentication, catalogue and enrolment. Local and Render demonstrations run all routes in one process. An AWS deployment uses MongoDB Atlas so sessions and progress are shared across replicas. Passwords are salted and hashed with scrypt; session tokens are hashed in storage and delivered in HttpOnly cookies.

## Repository structure

- `src/`: API services and storage adapters
- `public/`: responsive HTML/CSS/JavaScript frontend
- `test/`: API integration tests
- `Dockerfile`: non-root runtime image
- `infra/aws/`: Terraform VPC, EKS, ECR, S3, CloudFront, DNS and ECS build-agent infrastructure
- `k8s/`: workload, ClusterIP, ALB ingress, resource limits, readiness and autoscaling definitions
- `Jenkinsfile`: validate, gated infrastructure apply and frontend distribution pipeline
- `ci/`: Jenkins agent image and backend deployment script
- `docs/aws-runbook.md`: AWS deployment and cleanup instructions

## Deployment modes

| Mode | Application | Persistence | Status |
|---|---|---|---|
| Local | One Node.js HTTP process | In memory | Tested using Node integration tests |
| Vercel portfolio demo | Static responsive frontend | Browser-local profiles and progress | [Live](https://cloudopsacademy.vercel.app/) |
| AWS reference | S3 + CloudFront + EKS + ALB | MongoDB Atlas | Infrastructure and manifests supplied; requires cloud configuration, plan review and live validation |

The AWS environment incurs charges for EKS, EC2 nodes, NAT gateway, load balancer, logs and other resources. Do not run Terraform apply merely to inspect the project. See the runbook for staged setup and teardown. No real cloud credentials or account IDs are committed.

## Security and operational notes

The example uses private Kubernetes nodes, restricted cluster administrative CIDRs, encrypted storage, immutable container tags and private S3 with CloudFront origin access control. The demo rate limiter is process-local; for production add distributed rate limiting, WAF, centralised observability, backup and retention policies, scoped service identities and independent security review. No claims are made of a production AWS deployment.
