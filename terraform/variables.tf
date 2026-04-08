variable "aws_region" {
  type    = string
  default = "us-east-1"
}

variable "project_name" {
  type    = string
  default = "restaurant"
}

variable "vpc_cidr" {
  type    = string
  default = "10.0.0.0/16"
}

variable "node_instance_type" {
  type    = string
  default = "t3.medium"
}

variable "db_instance_class" {
  type    = string
  default = "db.t3.micro"
}

variable "db_name" {
  type    = string
  default = "restaurant_app"
}

variable "db_username" {
  type    = string
  default = "restaurant_user"
}

variable "db_password" {
  type      = string
  sensitive = true
}

variable "ecr_repository_name" {
  type    = string
  default = "restaurant-app"
}
