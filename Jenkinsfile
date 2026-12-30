pipeline {
  agent { label 'ecs-fargate' }
  options { disableConcurrentBuilds(); timestamps(); timeout(time: 90, unit: 'MINUTES') }
  parameters {
    booleanParam(name: 'APPLY_INFRA', defaultValue: false, description: 'Provision billable AWS resources after approval')
    booleanParam(name: 'PUBLISH_FRONTEND', defaultValue: false, description: 'Sync static assets to provisioned S3')
    string(name: 'STATE_BUCKET', defaultValue: '', description: 'Existing encrypted, versioned remote-state bucket')
    string(name: 'AWS_REGION', defaultValue: 'eu-west-2', description: 'Deployment region')
    string(name: 'FRONTEND_BUCKET', defaultValue: '', description: 'Bucket output from Terraform')
    string(name: 'CLOUDFRONT_ID', defaultValue: '', description: 'Distribution output from Terraform')
  }
  stages {
    stage('Checkout') { steps { checkout scm } }
    stage('Infrastructure validation') {
      steps { dir('infra/aws') { sh 'terraform init -backend=false && terraform validate' } }
    }
    stage('Plan') {
      when { expression { params.APPLY_INFRA } }
      steps { dir('infra/aws') {
        withCredentials([file(credentialsId: 'academy-tfvars', variable: 'TFVARS')]) {
          sh '''
            test -n "$STATE_BUCKET"
            terraform init -reconfigure -backend-config="bucket=$STATE_BUCKET" -backend-config="key=cloudopsacademy/dev.tfstate" -backend-config="region=$AWS_REGION" -backend-config="encrypt=true" -backend-config="use_lockfile=true"
            terraform plan -var-file="$TFVARS" -out=tfplan
          '''
        }
      } }
    }
    stage('Approve and apply') {
      when { expression { params.APPLY_INFRA } }
      input { message 'Apply the reviewed plan? This creates billable AWS resources.' }
      steps { dir('infra/aws') { sh 'terraform apply -input=false tfplan' } }
    }
    stage('Publish static assets') {
      when { expression { params.PUBLISH_FRONTEND } }
      steps { sh '''
        test -n "$FRONTEND_BUCKET" && test -n "$CLOUDFRONT_ID"
        aws s3 sync public/ "s3://$FRONTEND_BUCKET/" --delete
        aws cloudfront create-invalidation --distribution-id "$CLOUDFRONT_ID" --paths '/*'
      ''' }
    }
  }
  post { always { sh 'rm -f infra/aws/tfplan || true' } }
}
