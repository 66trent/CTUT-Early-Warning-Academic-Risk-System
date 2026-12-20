import { MigrationInterface, QueryRunner } from 'typeorm';

export class Phase14SessionData1797700470930 implements MigrationInterface {
  name = 'Phase14SessionData1797700470930';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TYPE "public"."attendance_mark" AS ENUM('P', 'L', 'E', 'A')`);
    await queryRunner.query(
      `CREATE TABLE "attendance_status_maps" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "term_id" character varying(10) NOT NULL, "section_code" character varying(30) NOT NULL, "acronym" character varying(10) NOT NULL, "description" character varying(100), "mark" "public"."attendance_mark" NOT NULL, "guessed" boolean NOT NULL, "confirmed_by" character varying(20), "confirmed_at" TIMESTAMP WITH TIME ZONE NOT NULL, CONSTRAINT "PK_e743807fc9a734243acc6011f5d" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_0d5254fe1a841f22ec0cf18d52" ON "attendance_status_maps" ("term_id", "section_code", "acronym") `,
    );
    await queryRunner.query(
      `CREATE TABLE "section_groups" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "term_id" character varying(10) NOT NULL, "course_id" character varying(20) NOT NULL, "section_code" character varying(30) NOT NULL, "group_key" character varying(100) NOT NULL, "group_name" character varying(100) NOT NULL, "import_batch_id" uuid NOT NULL, CONSTRAINT "PK_6b7efb4978d5e14e5b218056545" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_fd2eb54c886c5a0c134318087a" ON "section_groups" ("import_batch_id") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_21c8a7e15ee7fbb8338dc872c2" ON "section_groups" ("term_id", "section_code", "group_key") `,
    );
    await queryRunner.query(
      `CREATE TABLE "class_sessions" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "term_id" character varying(10) NOT NULL, "course_id" character varying(20) NOT NULL, "section_code" character varying(30) NOT NULL, "session_key" character varying(100) NOT NULL, "start_at" TIMESTAMP WITH TIME ZONE NOT NULL, "duration_minutes" integer NOT NULL, "group_id" uuid, "source_created_at" TIMESTAMP WITH TIME ZONE, "description" character varying(255), "source_ref" character varying(50), "import_batch_id" uuid NOT NULL, CONSTRAINT "PK_dc034da48c6e0cf95c51f606c4e" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_49871042dd388a5755189b6d9e" ON "class_sessions" ("import_batch_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_8d58ce947fc5fdd01ea691dacc" ON "class_sessions" ("group_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_20a5e016286d068f6053f83a4a" ON "class_sessions" ("term_id", "course_id") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_e080ad437cb6f5d4f9b89e2916" ON "class_sessions" ("term_id", "section_code", "session_key") `,
    );
    await queryRunner.query(
      `CREATE TABLE "learning_resources" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "term_id" character varying(10) NOT NULL, "course_id" character varying(20) NOT NULL, "section_code" character varying(30) NOT NULL, "resource_key" character varying(150) NOT NULL, "resource_type" character varying(20) NOT NULL, "name" character varying(255) NOT NULL, "posted_at" TIMESTAMP WITH TIME ZONE NOT NULL, "restricted" boolean NOT NULL DEFAULT false, "source_ref" character varying(50), "import_batch_id" uuid NOT NULL, CONSTRAINT "PK_1012bb5224f1a3f663f08de41fb" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_80568ad0673d2488044938669d" ON "learning_resources" ("import_batch_id") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_b5845a557e3470b2b6d84ce0aa" ON "learning_resources" ("term_id", "section_code", "resource_key") `,
    );
    await queryRunner.query(
      `CREATE TABLE "content_audiences" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "activity_id" uuid, "resource_id" uuid, "group_id" uuid, "enrollment_id" uuid, "import_batch_id" uuid NOT NULL, CONSTRAINT "CHK_content_audiences_target" CHECK (("activity_id" IS NULL) <> ("resource_id" IS NULL) AND ("group_id" IS NULL) <> ("enrollment_id" IS NULL)), CONSTRAINT "PK_90de04709378bd55631a3fb9067" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_b30d1838d16fd513bffd678275" ON "content_audiences" ("import_batch_id") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_6a7399f427c5a0231c61b7fc4a" ON "content_audiences" ("resource_id", "enrollment_id") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_4ceb51fc79e835164283484e1f" ON "content_audiences" ("resource_id", "group_id") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_7024bfb356c4fb3fd70db769d6" ON "content_audiences" ("activity_id", "enrollment_id") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_61c5791ffbabe39f1fc4e48805" ON "content_audiences" ("activity_id", "group_id") `,
    );
    await queryRunner.query(
      `CREATE TABLE "daily_activities" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "enrollment_id" uuid NOT NULL, "activity_date" date NOT NULL, "learning_actions" integer NOT NULL, "course_views" integer NOT NULL, "attendance_actions" integer NOT NULL, "total_events" integer NOT NULL, "first_learning_at" TIMESTAMP WITH TIME ZONE, "last_learning_at" TIMESTAMP WITH TIME ZONE, "import_batch_id" uuid NOT NULL, CONSTRAINT "PK_c9ad6830783dbd1a7337ea21a18" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_f31f0eb7763a18642e6a33aff8" ON "daily_activities" ("import_batch_id") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_68dac32453edefdb97fb63c9a2" ON "daily_activities" ("enrollment_id", "activity_date") `,
    );
    await queryRunner.query(
      `CREATE TABLE "lms_due_overrides" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "activity_id" uuid NOT NULL, "group_id" uuid, "enrollment_id" uuid, "due_at" TIMESTAMP WITH TIME ZONE NOT NULL, "set_at" TIMESTAMP WITH TIME ZONE, "import_batch_id" uuid NOT NULL, CONSTRAINT "CHK_lms_due_overrides_target" CHECK (("group_id" IS NULL) <> ("enrollment_id" IS NULL)), CONSTRAINT "PK_3ab65e98dc705c8ec0e24cf61d5" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_ab1967b4ea4ba69ea75f1b49df" ON "lms_due_overrides" ("import_batch_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_fe704a1f820d77705a4ea227ee" ON "lms_due_overrides" ("enrollment_id") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_37ee41ba79192b279c3abae797" ON "lms_due_overrides" ("activity_id", "enrollment_id") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_51706604d82b80fe6407e09b69" ON "lms_due_overrides" ("activity_id", "group_id") `,
    );
    await queryRunner.query(
      `CREATE TABLE "lms_grades" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "enrollment_id" uuid NOT NULL, "activity_id" uuid NOT NULL, "score" double precision NOT NULL, "max_score" double precision, "graded_at" TIMESTAMP WITH TIME ZONE, "source" character varying(20) NOT NULL, "import_batch_id" uuid NOT NULL, CONSTRAINT "CHK_lms_grades_score" CHECK ("score" >= 0 AND ("max_score" IS NULL OR "score" <= "max_score")), CONSTRAINT "PK_fc332f5191c42c5fab8aff25aca" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_0d7ddac790c6196c4989140ce4" ON "lms_grades" ("import_batch_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_292cab318d71d9d3d51748c017" ON "lms_grades" ("activity_id") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_af122f11b8b2c875e504ea4a2b" ON "lms_grades" ("enrollment_id", "activity_id") `,
    );
    await queryRunner.query(
      `CREATE TABLE "resource_views" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "enrollment_id" uuid NOT NULL, "resource_id" uuid NOT NULL, "first_viewed_at" TIMESTAMP WITH TIME ZONE NOT NULL, "import_batch_id" uuid NOT NULL, CONSTRAINT "PK_2b26d8a0d3aa3984fdc89e60f32" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_161372f416a8ba77277f00b6c8" ON "resource_views" ("import_batch_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_db3f9e264818f0ea8da72474cc" ON "resource_views" ("resource_id") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_cea91c8d6d9a83da7b6a7a8f60" ON "resource_views" ("enrollment_id", "resource_id") `,
    );
    await queryRunner.query(
      `CREATE TABLE "section_group_members" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "group_id" uuid NOT NULL, "enrollment_id" uuid NOT NULL, "import_batch_id" uuid NOT NULL, CONSTRAINT "PK_9dde56b08943833e8503315cfe8" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_a6aab1d54e5daf710064a37063" ON "section_group_members" ("import_batch_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_6af43a9bbf356cc966e7b6c105" ON "section_group_members" ("enrollment_id") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_aa9a1e77da4850174d52ab0eb1" ON "section_group_members" ("group_id", "enrollment_id") `,
    );
    await queryRunner.query(
      `CREATE TABLE "section_source_coverages" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "term_id" character varying(10) NOT NULL, "course_id" character varying(20) NOT NULL, "section_code" character varying(30) NOT NULL, "source" character varying(20) NOT NULL, "builder_version" character varying(30), "log_from" TIMESTAMP WITH TIME ZONE, "log_until" TIMESTAMP WITH TIME ZONE, "backup_at" TIMESTAMP WITH TIME ZONE, "attendance_exported_at" TIMESTAMP WITH TIME ZONE, "gradebook_exported_at" TIMESTAMP WITH TIME ZONE, "planned_activity_count" integer, "import_batch_id" uuid NOT NULL, CONSTRAINT "PK_e330205d151c3092d7a21d8ea92" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_9ee4b27a8823edec3560c33b6b" ON "section_source_coverages" ("import_batch_id") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_ea2571c4bdd31f47737b8ace3e" ON "section_source_coverages" ("term_id", "section_code") `,
    );
    await queryRunner.query(
      `CREATE TABLE "session_attendances" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "enrollment_id" uuid NOT NULL, "session_id" uuid NOT NULL, "mark" "public"."attendance_mark" NOT NULL, "raw_acronym" character varying(10) NOT NULL, "recorded_at" TIMESTAMP WITH TIME ZONE, "self_marked" boolean, "off_campus" boolean, "import_batch_id" uuid NOT NULL, CONSTRAINT "PK_1e4253040261f8810f2a4c40f8e" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_3ad2eed553e5ebcc9d1a2046cd" ON "session_attendances" ("import_batch_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_578e98c3a03922781c57fc678a" ON "session_attendances" ("session_id") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_bc947f25bb4bdc9e31491fc697" ON "session_attendances" ("enrollment_id", "session_id") `,
    );
    await queryRunner.query(`ALTER TABLE "enrollments" ADD "enrolled_at" TIMESTAMP WITH TIME ZONE`);
    await queryRunner.query(`ALTER TABLE "lms_activities" ADD "opens_at" TIMESTAMP WITH TIME ZONE`);
    await queryRunner.query(`ALTER TABLE "lms_activities" ADD "added_at" TIMESTAMP WITH TIME ZONE`);
    await queryRunner.query(`ALTER TABLE "lms_activities" ADD "max_score" double precision`);
    await queryRunner.query(
      `ALTER TABLE "lms_activities" ADD "restricted" boolean NOT NULL DEFAULT false`,
    );
    await queryRunner.query(`ALTER TABLE "lms_activities" ADD "source_ref" character varying(50)`);
    await queryRunner.query(
      `ALTER TABLE "lms_assignment_submissions" ADD "first_submitted_at" TIMESTAMP WITH TIME ZONE`,
    );
    await queryRunner.query(
      `ALTER TABLE "attendance_status_maps" ADD CONSTRAINT "FK_65f3a5e16754c766c3b9b992897" FOREIGN KEY ("term_id") REFERENCES "terms"("term_id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "attendance_status_maps" ADD CONSTRAINT "FK_d85a75eed57ed38e7e605d298af" FOREIGN KEY ("confirmed_by") REFERENCES "users"("user_id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "section_groups" ADD CONSTRAINT "FK_b140f3adb86ddfc3016591211df" FOREIGN KEY ("term_id") REFERENCES "terms"("term_id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "section_groups" ADD CONSTRAINT "FK_eed495b2d7eee6cd0280dcb1c34" FOREIGN KEY ("course_id") REFERENCES "courses"("course_id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "section_groups" ADD CONSTRAINT "FK_fd2eb54c886c5a0c134318087a4" FOREIGN KEY ("import_batch_id") REFERENCES "import_batches"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "class_sessions" ADD CONSTRAINT "FK_37c35bb09b9ac17d8d70a2fed8c" FOREIGN KEY ("term_id") REFERENCES "terms"("term_id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "class_sessions" ADD CONSTRAINT "FK_1397d1e5d657291c564326ef505" FOREIGN KEY ("course_id") REFERENCES "courses"("course_id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "class_sessions" ADD CONSTRAINT "FK_8d58ce947fc5fdd01ea691dacc0" FOREIGN KEY ("group_id") REFERENCES "section_groups"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "class_sessions" ADD CONSTRAINT "FK_49871042dd388a5755189b6d9e2" FOREIGN KEY ("import_batch_id") REFERENCES "import_batches"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "learning_resources" ADD CONSTRAINT "FK_aa9a4019b68d6d42da4baaecb12" FOREIGN KEY ("term_id") REFERENCES "terms"("term_id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "learning_resources" ADD CONSTRAINT "FK_f72e9a080365d4039a964a424fe" FOREIGN KEY ("course_id") REFERENCES "courses"("course_id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "learning_resources" ADD CONSTRAINT "FK_80568ad0673d2488044938669dc" FOREIGN KEY ("import_batch_id") REFERENCES "import_batches"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "content_audiences" ADD CONSTRAINT "FK_8072b88e8750759e74b995b2f4c" FOREIGN KEY ("activity_id") REFERENCES "lms_activities"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "content_audiences" ADD CONSTRAINT "FK_cc0ca9255926d0edf707cadd2ec" FOREIGN KEY ("resource_id") REFERENCES "learning_resources"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "content_audiences" ADD CONSTRAINT "FK_94207928b2d11c3db44a0e800a0" FOREIGN KEY ("group_id") REFERENCES "section_groups"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "content_audiences" ADD CONSTRAINT "FK_7b9a9712ffaaf4ae07e0ed4bed4" FOREIGN KEY ("enrollment_id") REFERENCES "enrollments"("enrollment_id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "content_audiences" ADD CONSTRAINT "FK_b30d1838d16fd513bffd678275f" FOREIGN KEY ("import_batch_id") REFERENCES "import_batches"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "daily_activities" ADD CONSTRAINT "FK_2c15b192b00d5874eb40dfb7186" FOREIGN KEY ("enrollment_id") REFERENCES "enrollments"("enrollment_id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "daily_activities" ADD CONSTRAINT "FK_f31f0eb7763a18642e6a33aff85" FOREIGN KEY ("import_batch_id") REFERENCES "import_batches"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "lms_due_overrides" ADD CONSTRAINT "FK_1e55536d249872224e6f8e0e028" FOREIGN KEY ("activity_id") REFERENCES "lms_activities"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "lms_due_overrides" ADD CONSTRAINT "FK_b24fd47d85977481abc27a88619" FOREIGN KEY ("group_id") REFERENCES "section_groups"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "lms_due_overrides" ADD CONSTRAINT "FK_fe704a1f820d77705a4ea227eeb" FOREIGN KEY ("enrollment_id") REFERENCES "enrollments"("enrollment_id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "lms_due_overrides" ADD CONSTRAINT "FK_ab1967b4ea4ba69ea75f1b49dfb" FOREIGN KEY ("import_batch_id") REFERENCES "import_batches"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "lms_grades" ADD CONSTRAINT "FK_bb3306809e82c95d2b502dfd4ab" FOREIGN KEY ("enrollment_id") REFERENCES "enrollments"("enrollment_id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "lms_grades" ADD CONSTRAINT "FK_292cab318d71d9d3d51748c0175" FOREIGN KEY ("activity_id") REFERENCES "lms_activities"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "lms_grades" ADD CONSTRAINT "FK_0d7ddac790c6196c4989140ce4b" FOREIGN KEY ("import_batch_id") REFERENCES "import_batches"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "resource_views" ADD CONSTRAINT "FK_2d13c131404b485c239af06bcea" FOREIGN KEY ("enrollment_id") REFERENCES "enrollments"("enrollment_id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "resource_views" ADD CONSTRAINT "FK_db3f9e264818f0ea8da72474cc2" FOREIGN KEY ("resource_id") REFERENCES "learning_resources"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "resource_views" ADD CONSTRAINT "FK_161372f416a8ba77277f00b6c8e" FOREIGN KEY ("import_batch_id") REFERENCES "import_batches"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "section_group_members" ADD CONSTRAINT "FK_3ee3a99cfdbfbf77716b1dfd50d" FOREIGN KEY ("group_id") REFERENCES "section_groups"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "section_group_members" ADD CONSTRAINT "FK_6af43a9bbf356cc966e7b6c1051" FOREIGN KEY ("enrollment_id") REFERENCES "enrollments"("enrollment_id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "section_group_members" ADD CONSTRAINT "FK_a6aab1d54e5daf710064a370639" FOREIGN KEY ("import_batch_id") REFERENCES "import_batches"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "section_source_coverages" ADD CONSTRAINT "FK_ceda1b389d697574a782aec1d9d" FOREIGN KEY ("term_id") REFERENCES "terms"("term_id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "section_source_coverages" ADD CONSTRAINT "FK_722108a144f420ebd9b867b29d4" FOREIGN KEY ("course_id") REFERENCES "courses"("course_id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "section_source_coverages" ADD CONSTRAINT "FK_9ee4b27a8823edec3560c33b6bd" FOREIGN KEY ("import_batch_id") REFERENCES "import_batches"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "session_attendances" ADD CONSTRAINT "FK_b9365a7c40ab18a6ad4878e7240" FOREIGN KEY ("enrollment_id") REFERENCES "enrollments"("enrollment_id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "session_attendances" ADD CONSTRAINT "FK_578e98c3a03922781c57fc678ae" FOREIGN KEY ("session_id") REFERENCES "class_sessions"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "session_attendances" ADD CONSTRAINT "FK_3ad2eed553e5ebcc9d1a2046cda" FOREIGN KEY ("import_batch_id") REFERENCES "import_batches"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "session_attendances" DROP CONSTRAINT "FK_3ad2eed553e5ebcc9d1a2046cda"`,
    );
    await queryRunner.query(
      `ALTER TABLE "session_attendances" DROP CONSTRAINT "FK_578e98c3a03922781c57fc678ae"`,
    );
    await queryRunner.query(
      `ALTER TABLE "session_attendances" DROP CONSTRAINT "FK_b9365a7c40ab18a6ad4878e7240"`,
    );
    await queryRunner.query(
      `ALTER TABLE "section_source_coverages" DROP CONSTRAINT "FK_9ee4b27a8823edec3560c33b6bd"`,
    );
    await queryRunner.query(
      `ALTER TABLE "section_source_coverages" DROP CONSTRAINT "FK_722108a144f420ebd9b867b29d4"`,
    );
    await queryRunner.query(
      `ALTER TABLE "section_source_coverages" DROP CONSTRAINT "FK_ceda1b389d697574a782aec1d9d"`,
    );
    await queryRunner.query(
      `ALTER TABLE "section_group_members" DROP CONSTRAINT "FK_a6aab1d54e5daf710064a370639"`,
    );
    await queryRunner.query(
      `ALTER TABLE "section_group_members" DROP CONSTRAINT "FK_6af43a9bbf356cc966e7b6c1051"`,
    );
    await queryRunner.query(
      `ALTER TABLE "section_group_members" DROP CONSTRAINT "FK_3ee3a99cfdbfbf77716b1dfd50d"`,
    );
    await queryRunner.query(
      `ALTER TABLE "resource_views" DROP CONSTRAINT "FK_161372f416a8ba77277f00b6c8e"`,
    );
    await queryRunner.query(
      `ALTER TABLE "resource_views" DROP CONSTRAINT "FK_db3f9e264818f0ea8da72474cc2"`,
    );
    await queryRunner.query(
      `ALTER TABLE "resource_views" DROP CONSTRAINT "FK_2d13c131404b485c239af06bcea"`,
    );
    await queryRunner.query(
      `ALTER TABLE "lms_grades" DROP CONSTRAINT "FK_0d7ddac790c6196c4989140ce4b"`,
    );
    await queryRunner.query(
      `ALTER TABLE "lms_grades" DROP CONSTRAINT "FK_292cab318d71d9d3d51748c0175"`,
    );
    await queryRunner.query(
      `ALTER TABLE "lms_grades" DROP CONSTRAINT "FK_bb3306809e82c95d2b502dfd4ab"`,
    );
    await queryRunner.query(
      `ALTER TABLE "lms_due_overrides" DROP CONSTRAINT "FK_ab1967b4ea4ba69ea75f1b49dfb"`,
    );
    await queryRunner.query(
      `ALTER TABLE "lms_due_overrides" DROP CONSTRAINT "FK_fe704a1f820d77705a4ea227eeb"`,
    );
    await queryRunner.query(
      `ALTER TABLE "lms_due_overrides" DROP CONSTRAINT "FK_b24fd47d85977481abc27a88619"`,
    );
    await queryRunner.query(
      `ALTER TABLE "lms_due_overrides" DROP CONSTRAINT "FK_1e55536d249872224e6f8e0e028"`,
    );
    await queryRunner.query(
      `ALTER TABLE "daily_activities" DROP CONSTRAINT "FK_f31f0eb7763a18642e6a33aff85"`,
    );
    await queryRunner.query(
      `ALTER TABLE "daily_activities" DROP CONSTRAINT "FK_2c15b192b00d5874eb40dfb7186"`,
    );
    await queryRunner.query(
      `ALTER TABLE "content_audiences" DROP CONSTRAINT "FK_b30d1838d16fd513bffd678275f"`,
    );
    await queryRunner.query(
      `ALTER TABLE "content_audiences" DROP CONSTRAINT "FK_7b9a9712ffaaf4ae07e0ed4bed4"`,
    );
    await queryRunner.query(
      `ALTER TABLE "content_audiences" DROP CONSTRAINT "FK_94207928b2d11c3db44a0e800a0"`,
    );
    await queryRunner.query(
      `ALTER TABLE "content_audiences" DROP CONSTRAINT "FK_cc0ca9255926d0edf707cadd2ec"`,
    );
    await queryRunner.query(
      `ALTER TABLE "content_audiences" DROP CONSTRAINT "FK_8072b88e8750759e74b995b2f4c"`,
    );
    await queryRunner.query(
      `ALTER TABLE "learning_resources" DROP CONSTRAINT "FK_80568ad0673d2488044938669dc"`,
    );
    await queryRunner.query(
      `ALTER TABLE "learning_resources" DROP CONSTRAINT "FK_f72e9a080365d4039a964a424fe"`,
    );
    await queryRunner.query(
      `ALTER TABLE "learning_resources" DROP CONSTRAINT "FK_aa9a4019b68d6d42da4baaecb12"`,
    );
    await queryRunner.query(
      `ALTER TABLE "class_sessions" DROP CONSTRAINT "FK_49871042dd388a5755189b6d9e2"`,
    );
    await queryRunner.query(
      `ALTER TABLE "class_sessions" DROP CONSTRAINT "FK_8d58ce947fc5fdd01ea691dacc0"`,
    );
    await queryRunner.query(
      `ALTER TABLE "class_sessions" DROP CONSTRAINT "FK_1397d1e5d657291c564326ef505"`,
    );
    await queryRunner.query(
      `ALTER TABLE "class_sessions" DROP CONSTRAINT "FK_37c35bb09b9ac17d8d70a2fed8c"`,
    );
    await queryRunner.query(
      `ALTER TABLE "section_groups" DROP CONSTRAINT "FK_fd2eb54c886c5a0c134318087a4"`,
    );
    await queryRunner.query(
      `ALTER TABLE "section_groups" DROP CONSTRAINT "FK_eed495b2d7eee6cd0280dcb1c34"`,
    );
    await queryRunner.query(
      `ALTER TABLE "section_groups" DROP CONSTRAINT "FK_b140f3adb86ddfc3016591211df"`,
    );
    await queryRunner.query(
      `ALTER TABLE "attendance_status_maps" DROP CONSTRAINT "FK_d85a75eed57ed38e7e605d298af"`,
    );
    await queryRunner.query(
      `ALTER TABLE "attendance_status_maps" DROP CONSTRAINT "FK_65f3a5e16754c766c3b9b992897"`,
    );
    await queryRunner.query(
      `ALTER TABLE "lms_assignment_submissions" DROP COLUMN "first_submitted_at"`,
    );
    await queryRunner.query(`ALTER TABLE "lms_activities" DROP COLUMN "source_ref"`);
    await queryRunner.query(`ALTER TABLE "lms_activities" DROP COLUMN "restricted"`);
    await queryRunner.query(`ALTER TABLE "lms_activities" DROP COLUMN "max_score"`);
    await queryRunner.query(`ALTER TABLE "lms_activities" DROP COLUMN "added_at"`);
    await queryRunner.query(`ALTER TABLE "lms_activities" DROP COLUMN "opens_at"`);
    await queryRunner.query(`ALTER TABLE "enrollments" DROP COLUMN "enrolled_at"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_bc947f25bb4bdc9e31491fc697"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_578e98c3a03922781c57fc678a"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_3ad2eed553e5ebcc9d1a2046cd"`);
    await queryRunner.query(`DROP TABLE "session_attendances"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_ea2571c4bdd31f47737b8ace3e"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_9ee4b27a8823edec3560c33b6b"`);
    await queryRunner.query(`DROP TABLE "section_source_coverages"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_aa9a1e77da4850174d52ab0eb1"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_6af43a9bbf356cc966e7b6c105"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_a6aab1d54e5daf710064a37063"`);
    await queryRunner.query(`DROP TABLE "section_group_members"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_cea91c8d6d9a83da7b6a7a8f60"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_db3f9e264818f0ea8da72474cc"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_161372f416a8ba77277f00b6c8"`);
    await queryRunner.query(`DROP TABLE "resource_views"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_af122f11b8b2c875e504ea4a2b"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_292cab318d71d9d3d51748c017"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_0d7ddac790c6196c4989140ce4"`);
    await queryRunner.query(`DROP TABLE "lms_grades"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_51706604d82b80fe6407e09b69"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_37ee41ba79192b279c3abae797"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_fe704a1f820d77705a4ea227ee"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_ab1967b4ea4ba69ea75f1b49df"`);
    await queryRunner.query(`DROP TABLE "lms_due_overrides"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_68dac32453edefdb97fb63c9a2"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_f31f0eb7763a18642e6a33aff8"`);
    await queryRunner.query(`DROP TABLE "daily_activities"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_61c5791ffbabe39f1fc4e48805"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_7024bfb356c4fb3fd70db769d6"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_4ceb51fc79e835164283484e1f"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_6a7399f427c5a0231c61b7fc4a"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_b30d1838d16fd513bffd678275"`);
    await queryRunner.query(`DROP TABLE "content_audiences"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_b5845a557e3470b2b6d84ce0aa"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_80568ad0673d2488044938669d"`);
    await queryRunner.query(`DROP TABLE "learning_resources"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_e080ad437cb6f5d4f9b89e2916"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_20a5e016286d068f6053f83a4a"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_8d58ce947fc5fdd01ea691dacc"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_49871042dd388a5755189b6d9e"`);
    await queryRunner.query(`DROP TABLE "class_sessions"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_21c8a7e15ee7fbb8338dc872c2"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_fd2eb54c886c5a0c134318087a"`);
    await queryRunner.query(`DROP TABLE "section_groups"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_0d5254fe1a841f22ec0cf18d52"`);
    await queryRunner.query(`DROP TABLE "attendance_status_maps"`);
    await queryRunner.query(`DROP TYPE "public"."attendance_mark"`);
  }
}
