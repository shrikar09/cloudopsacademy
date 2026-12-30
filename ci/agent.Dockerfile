FROM jenkins/inbound-agent:latest-jdk21
USER root
# Download versioned tools with checksum verification in your approved build environment.
COPY --from=hashicorp/terraform:1.11.4 /bin/terraform /usr/local/bin/terraform
COPY --from=public.ecr.aws/aws-cli/aws-cli:2.24.18 /usr/local/aws-cli/ /usr/local/aws-cli/
RUN ln -s /usr/local/aws-cli/v2/current/bin/aws /usr/local/bin/aws && apt-get update && apt-get install -y --no-install-recommends ca-certificates curl unzip git zip && rm -rf /var/lib/apt/lists/*
ARG KUBECTL_VERSION=v1.33.0
RUN curl -fsSLO "https://dl.k8s.io/release/${KUBECTL_VERSION}/bin/linux/amd64/kubectl" && curl -fsSLO "https://dl.k8s.io/release/${KUBECTL_VERSION}/bin/linux/amd64/kubectl.sha256" && echo "$(cat kubectl.sha256)  kubectl" | sha256sum -c - && install kubectl /usr/local/bin/kubectl && rm kubectl kubectl.sha256
USER jenkins
