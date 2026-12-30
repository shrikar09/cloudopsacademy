variable "region" {
  type = string
  default = "eu-west-2"
}
variable "environment" {
  type = string
  default = "dev"
}
variable "admin_cidrs" {
  type = list(string)
  description = "Trusted CIDRs for the EKS public endpoint and Jenkins administration; never use 0.0.0.0/0."
  validation {
    condition = length(var.admin_cidrs) > 0 && !contains(var.admin_cidrs, "0.0.0.0/0") && !contains(var.admin_cidrs, "::/0")
    error_message = "Provide restricted source CIDRs."
  }
}
variable "domain_name" {
  type = string
  default = ""
  description = "Optional frontend domain; must already be owned by you."
}
variable "hosted_zone_id" {
  type = string
  default = ""
}
variable "cloudfront_certificate_arn" {
  type = string
  default = ""
  description = "Issued ACM certificate in us-east-1 for the frontend domain."
}
variable "api_origin_domain" {
  type = string
  default = ""
  description = "TLS-enabled API hostname (e.g. api.example.com), set after ALB and DNS are ready."
}
variable "agent_task_role_arn" {
  type = string
  default = ""
  description = "Optional pre-created scoped build/deployment role for Jenkins ECS tasks."
}
variable "agent_image" {
  type = string
  default = ""
  description = "Optional custom inbound Jenkins agent image, built with ci/agent.Dockerfile."
}
variable "jenkins_controller_url" {
  type = string
  default = ""
  description = "Private HTTPS Jenkins controller URL reachable by ECS agents."
}
variable "jenkins_ami_id" {
  type = string
  default = ""
  description = "Optional Ubuntu 24.04 LTS AMI for an EC2 Jenkins controller."
}
variable "jenkins_instance_profile" {
  type = string
  default = ""
  description = "Existing SSM-enabled EC2 instance profile with narrowly scoped ECS orchestration permissions."
}
