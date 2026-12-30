resource "aws_ecs_cluster" "ci" { name = "${local.name}-ci" }
resource "aws_cloudwatch_log_group" "agents" {
  name = "/ecs/${local.name}-jenkins"
  retention_in_days = 14
}
resource "aws_security_group" "jenkins" {
  name = "${local.name}-jenkins"
  vpc_id = aws_vpc.main.id
  egress {
    from_port = 0
    to_port = 0
    protocol = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }
}
resource "aws_security_group" "agents" {
  name = "${local.name}-agents"
  vpc_id = aws_vpc.main.id
  egress {
    from_port = 0
    to_port = 0
    protocol = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }
}
resource "aws_vpc_security_group_ingress_rule" "agent_to_controller" {
  security_group_id = aws_security_group.jenkins.id
  referenced_security_group_id = aws_security_group.agents.id
  ip_protocol = "tcp"
  from_port = 443
  to_port = 443
}
data "aws_iam_policy_document" "ecs_assume" {
  statement {
    actions = ["sts:AssumeRole"]
    principals {
      type = "Service"
      identifiers = ["ecs-tasks.amazonaws.com"]
    }
  }
}
resource "aws_iam_role" "execution" {
  name = "${local.name}-ecs-execution"
  assume_role_policy = data.aws_iam_policy_document.ecs_assume.json
}
resource "aws_iam_role_policy_attachment" "execution" {
  role = aws_iam_role.execution.name
  policy_arn = "arn:aws:iam::aws:policy/service-role/AmazonECSTaskExecutionRolePolicy"
}
resource "aws_ecs_task_definition" "agent" {
  count = var.agent_image == "" ? 0 : 1
  family = "${local.name}-agent"
  requires_compatibilities = ["FARGATE"]
  network_mode = "awsvpc"
  cpu = 512
  memory = 1024
  execution_role_arn = aws_iam_role.execution.arn
  task_role_arn = var.agent_task_role_arn == "" ? null : var.agent_task_role_arn
  container_definitions = jsonencode([{name="jenkins-agent",image=var.agent_image,essential=true,environment=[{name="JENKINS_URL",value=var.jenkins_controller_url}],logConfiguration={logDriver="awslogs",options={"awslogs-group"=aws_cloudwatch_log_group.agents.name,"awslogs-region"=var.region,"awslogs-stream-prefix"="agent"}}}])
}
resource "aws_instance" "jenkins" {
  count = var.jenkins_ami_id == "" || var.jenkins_instance_profile == "" ? 0 : 1
  ami = var.jenkins_ami_id
  instance_type = "t3.small"
  subnet_id = aws_subnet.private[0].id
  vpc_security_group_ids = [aws_security_group.jenkins.id]
  iam_instance_profile = var.jenkins_instance_profile
  associate_public_ip_address = false
  metadata_options { http_tokens = "required" }
  root_block_device {
    encrypted = true
    volume_size = 30
    volume_type = "gp3"
  }
  tags = { Name = "${local.name}-jenkins" }
}
