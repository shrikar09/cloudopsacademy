data "aws_caller_identity" "current" {}
resource "aws_s3_bucket" "frontend" {
  bucket = "${local.name}-${data.aws_caller_identity.current.account_id}"
}
resource "aws_s3_bucket_public_access_block" "frontend" {
  bucket = aws_s3_bucket.frontend.id
  block_public_acls = true
  ignore_public_acls = true
  block_public_policy = true
  restrict_public_buckets = true
}
resource "aws_s3_bucket_server_side_encryption_configuration" "frontend" {
  bucket = aws_s3_bucket.frontend.id
  rule {
    apply_server_side_encryption_by_default { sse_algorithm = "AES256" }
  }
}
resource "aws_cloudfront_origin_access_control" "frontend" {
  name = local.name
  origin_access_control_origin_type = "s3"
  signing_behavior = "always"
  signing_protocol = "sigv4"
}
resource "aws_cloudfront_distribution" "frontend" {
  enabled = true
  default_root_object = "index.html"
  aliases = var.domain_name == "" ? [] : [var.domain_name]
  origin {
    domain_name = aws_s3_bucket.frontend.bucket_regional_domain_name
    origin_id = "frontend"
    origin_access_control_id = aws_cloudfront_origin_access_control.frontend.id
  }
  dynamic "origin" {
    for_each = var.api_origin_domain == "" ? [] : [var.api_origin_domain]
    content {
      domain_name = origin.value
      origin_id = "api"
      custom_origin_config {
        http_port = 80
        https_port = 443
        origin_protocol_policy = "https-only"
        origin_ssl_protocols = ["TLSv1.2"]
      }
    }
  }
  default_cache_behavior {
    target_origin_id = "frontend"
    viewer_protocol_policy = "redirect-to-https"
    allowed_methods = ["GET","HEAD"]
    cached_methods = ["GET","HEAD"]
    cache_policy_id = "658327ea-f89d-4fab-a63d-7e88639e58f6"
    compress = true
  }
  dynamic "ordered_cache_behavior" {
    for_each = var.api_origin_domain == "" ? [] : [1]
    content {
      path_pattern = "/api/*"
      target_origin_id = "api"
      viewer_protocol_policy = "https-only"
      allowed_methods = ["GET","HEAD","OPTIONS","PUT","POST","PATCH","DELETE"]
      cached_methods = ["GET","HEAD"]
      cache_policy_id = "4135ea2d-6df8-44a3-9df3-4b5a84be39ad"
      origin_request_policy_id = "b689b0a8-53d0-40ab-baf2-68738e2966ac"
    }
  }
  restrictions {
    geo_restriction { restriction_type = "none" }
  }
  viewer_certificate {
    cloudfront_default_certificate = var.domain_name == ""
    acm_certificate_arn = var.domain_name == "" ? null : var.cloudfront_certificate_arn
    ssl_support_method = var.domain_name == "" ? null : "sni-only"
    minimum_protocol_version = var.domain_name == "" ? "TLSv1" : "TLSv1.2_2021"
  }
  price_class = "PriceClass_100"
}
resource "aws_s3_bucket_policy" "frontend" {
  bucket = aws_s3_bucket.frontend.id
  policy = jsonencode({Version="2012-10-17",Statement=[{Effect="Allow",Principal={Service="cloudfront.amazonaws.com"},Action="s3:GetObject",Resource="${aws_s3_bucket.frontend.arn}/*",Condition={StringEquals={"AWS:SourceArn"=aws_cloudfront_distribution.frontend.arn}}}]})
}
resource "aws_route53_record" "frontend" {
  count = var.domain_name == "" ? 0 : 1
  zone_id = var.hosted_zone_id
  name = var.domain_name
  type = "A"
  alias {
    name = aws_cloudfront_distribution.frontend.domain_name
    zone_id = aws_cloudfront_distribution.frontend.hosted_zone_id
    evaluate_target_health = false
  }
}
