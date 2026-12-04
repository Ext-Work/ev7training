-- CreateEnum
CREATE TYPE "AdminStatus" AS ENUM ('ACTIVE', 'SUSPENDED');

-- AlterTable
ALTER TABLE "admins" ADD COLUMN     "created_by" TEXT,
ADD COLUMN     "deleted_at" TIMESTAMP(3),
ADD COLUMN     "last_login_at" TIMESTAMP(3),
ADD COLUMN     "must_change_password" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "password_changed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "status" "AdminStatus" NOT NULL DEFAULT 'ACTIVE';

-- AlterTable
ALTER TABLE "drivers" ADD COLUMN     "car_model" TEXT,
ADD COLUMN     "case_id" TEXT;

-- AlterTable
ALTER TABLE "courses" ADD COLUMN     "is_mandatory" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "target_car_model" TEXT,
ADD COLUMN     "target_project_type" TEXT;

-- CreateTable
CREATE TABLE "admin_security_config" (
    "id" TEXT NOT NULL DEFAULT 'default',
    "password_max_age_days" INTEGER NOT NULL DEFAULT 90,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "admin_security_config_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "admin_audit_logs" (
    "id" TEXT NOT NULL,
    "actor_id" TEXT NOT NULL,
    "actor_username" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "target_id" TEXT,
    "target_username" TEXT,
    "detail" JSONB,
    "ip_address" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "admin_audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "external_api_logs" (
    "id" TEXT NOT NULL,
    "endpoint" TEXT NOT NULL,
    "method" TEXT NOT NULL DEFAULT 'POST',
    "request_body" JSONB NOT NULL,
    "response_body" JSONB,
    "status_code" INTEGER NOT NULL,
    "ip_address" TEXT,
    "api_key_used" TEXT,
    "created_count" INTEGER NOT NULL DEFAULT 0,
    "failed_count" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "external_api_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "admin_audit_logs_created_at_idx" ON "admin_audit_logs"("created_at");

-- CreateIndex
CREATE INDEX "admin_audit_logs_target_id_idx" ON "admin_audit_logs"("target_id");

-- CreateIndex
CREATE INDEX "external_api_logs_endpoint_created_at_idx" ON "external_api_logs"("endpoint", "created_at");

-- CreateIndex
CREATE INDEX "quiz_attempts_driver_id_idx" ON "quiz_attempts"("driver_id");

-- CreateIndex
CREATE INDEX "certificates_driver_id_idx" ON "certificates"("driver_id");

-- CreateIndex
CREATE INDEX "course_steps_course_id_idx" ON "course_steps"("course_id");

-- CreateIndex
CREATE INDEX "course_step_progress_step_id_idx" ON "course_step_progress"("step_id");

-- CreateIndex
CREATE INDEX "course_attempts_driver_id_course_id_idx" ON "course_attempts"("driver_id", "course_id");

