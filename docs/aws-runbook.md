# AWS deployment runbook

**Not executed against a live AWS account.** Review the Terraform plan and estimated costs first. The deployment uses a single NAT gateway to reduce development cost, not multi-AZ NAT resilience.

## Bootstrap

1. Select your AWS account and region; create an encrypted, versioned S3 state bucket with public access blocked. Configure Terraform state locking and restricted access. Authenticate with temporary credentials or a narrowly scoped assumed role.
2. Copy `infra/aws/terraform.tfvars.example` to a private tfvars file; replace the documentation CIDR with the trusted admin/CI egress addresses. Configure ACM and Route 53 only for a domain you own. Use an ACM certificate in us-east-1 for CloudFront and a regional certificate for the ALB. Do not commit secrets.
3. Run from `infra/aws`:

```bash
terraform init -backend-config="bucket=YOUR_STATE_BUCKET" -backend-config="key=cloudopsacademy/dev.tfstate" -backend-config="region=eu-west-2" -backend-config="encrypt=true" -backend-config="use_lockfile=true"
terraform validate
terraform plan -var-file=terraform.tfvars -out=tfplan
# Review estimated cost and all changes before executing:
terraform apply tfplan
```

Terraform 1.10+ is needed for the S3 lockfile option. Allow the IAM role for the operator to assume EKS access only as needed; the application node role is separate.

## Application

Build and push the immutable application image (e.g. full Git revision tag) on a trusted Docker-capable CI runner. Configure GitHub OIDC or a scoped workload role; do not use long-lived access keys.

```bash
export AWS_REGION=eu-west-2
export CLUSTER_NAME=cloudopsacademy-dev
export ECR_REPO="$(cd infra/aws && terraform output -raw ecr_repository)"
export ECR_IMAGE="$ECR_REPO:$(git rev-parse HEAD)"
aws ecr get-login-password --region "$AWS_REGION" | docker login --username AWS --password-stdin "${ECR_REPO%%/*}"
docker build -t "$ECR_IMAGE" .
docker push "$ECR_IMAGE"
```

Use AWS documentation to install the AWS Load Balancer Controller with its scoped IAM identity and Metrics Server for the HPA. Configure an issued regional API certificate and MongoDB Atlas with TLS and restricted network access (the VPC NAT egress IP or private connectivity). Create the namespace and Mongo secret without printing or committing the connection string. For production use a secret manager integration.

```bash
aws eks update-kubeconfig --name "$CLUSTER_NAME" --region "$AWS_REGION"
kubectl apply -f k8s/namespace.yaml
# Supply uri securely from your secret management process before proceeding.
# kubectl -n cloudops create secret generic mongo --from-env-file=/secure/mongo.env
export CERTIFICATE_ARN="YOUR_REGIONAL_ACM_CERTIFICATE_ARN"
export FRONTEND_ORIGIN="https://YOUR_FRONTEND_DOMAIN"
bash ci/deploy-api.sh
kubectl -n cloudops get ingress,deploy,svc,hpa
```

Set up `api.example.com` in your hosted zone as an alias to the ALB reported by the ingress; confirm the certificate matches the hostname. Set `api_origin_domain` in your private tfvars and re-plan/apply so CloudFront routes uncached API requests. Verify that CloudFront forwards viewer cookies and Origin but uses the API origin Host header and that the ALB only routes path-based API requests; restrict ALB ingress to your CloudFront origin strategy before production. For a custom domain validate its certificate and DNS. Sync frontend and invalidate cache:

```bash
aws s3 sync public/ "s3://$(cd infra/aws && terraform output -raw frontend_bucket)/"
aws cloudfront create-invalidation --distribution-id "$(cd infra/aws && terraform output -raw cloudfront_id)" --paths '/*'
```

Test account creation, login, catalogue, enrolment, progress, logout, pod readiness and cross-user isolation through the CloudFront URL. Verify the image scan, logs, and backups.

## Jenkins on EC2 with Fargate agents

Terraform creates the ECS cluster and security groups. Optional EC2 controller and task definition are enabled only when their explicit variables are supplied. Bootstrap Jenkins LTS on the private instance through SSM; use HTTPS internally (reverse proxy) and SSM port forwarding for administration. Configure Amazon ECS and Pipeline plugins, controller executors=0, ECS cloud with the task image/role, private subnets, agent security group, Fargate launch type, label `ecs-fargate`, and WebSocket transport. Provide a dedicated, scoped task role; the controller needs only ECS orchestration, restricted PassRole and read access. Use Jenkins Configuration as Code if standardising the setup. Add the private tfvars as the `academy-tfvars` secret file. Establish state and network prerequisites before triggering Jenkins.

Build `ci/agent.Dockerfile` on a trusted Docker-capable runner, scan it and push it to a private ECR repository before setting `agent_image`. Fargate agents cannot use a host Docker socket; use a separate authorised build runner with OIDC for application image releases. The Jenkins pipeline handles infrastructure validation, gated apply and static asset distribution; the API script deploys the scanned ECR image. Test all integrations after bootstrap.

## Teardown

Delete the Kubernetes ingress first to allow its controller to clean up the ALB; remove application resources. Empty disposable frontend and ECR artefacts only after checking what they contain. Use a reviewed Terraform destroy plan; do not delete the shared state bucket or unrelated DNS records. Confirm no orphaned load balancers, NAT gateways, EC2 instances, EKS clusters, log groups or snapshots remain.
