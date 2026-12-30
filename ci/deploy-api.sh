#!/usr/bin/env bash
set -euo pipefail
: "${ECR_IMAGE:?Full immutable ECR image URI required}"
: "${CERTIFICATE_ARN:?Regional ACM certificate ARN required}"
: "${CLUSTER_NAME:?EKS cluster name required}"
: "${FRONTEND_ORIGIN:?HTTPS frontend origin required}"
: "${AWS_REGION:?AWS region required}"
aws eks update-kubeconfig --name "$CLUSTER_NAME" --region "$AWS_REGION"
kubectl apply -f k8s/namespace.yaml
kubectl -n cloudops get secret mongo >/dev/null
sed -e "s|IMAGE_PLACEHOLDER|$ECR_IMAGE|g" -e "s|FRONTEND_ORIGIN_PLACEHOLDER|$FRONTEND_ORIGIN|g" k8s/services.yaml | kubectl apply -f -
sed "s|CERTIFICATE_ARN|$CERTIFICATE_ARN|g" k8s/ingress.yaml | kubectl apply -f -
for svc in auth catalog enrolment; do
  kubectl -n cloudops rollout status deployment/"$svc" --timeout=300s
done
