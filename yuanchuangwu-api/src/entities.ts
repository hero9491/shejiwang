import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  ManyToOne,
  PrimaryGeneratedColumn,
  Unique,
  UpdateDateColumn,
} from "typeorm";

export enum ReviewStatus { Pending = "pending", Published = "published", Rejected = "rejected", Offline = "offline" }
export enum UserStatus { Pending = "pending", Active = "active", Disabled = "disabled" }
export enum VideoJobStatus { Queued = "queued", Running = "running", Completed = "completed", Failed = "failed" }
export enum VideoJobMode { Standard = "standard", Smooth = "smooth" }

@Entity("users")
export class User {
  @PrimaryGeneratedColumn() id!: number;
  @Index({ unique: true }) @Column({ length: 64 }) username!: string;
  @Column({ select: false }) passwordHash!: string;
  @Column({ length: 64 }) nickname!: string;
  @Column({ nullable: true }) avatar?: string;
  @Column({ nullable: true, length: 64 }) wechat?: string;
  @Column({ nullable: true, length: 32 }) phone?: string;
  @Column({ type: "simple-enum", enum: UserStatus, default: UserStatus.Pending }) status!: UserStatus;
  @Column({ default: false }) isAdmin!: boolean;
  @Column({ default: 0 }) totalContacts!: number;
  @Column({ type: "datetime", nullable: true }) lastActiveAt?: Date;
  @CreateDateColumn() createdAt!: Date;
  @UpdateDateColumn() updatedAt!: Date;
}

@Entity("categories")
export class Category {
  @PrimaryGeneratedColumn() id!: number;
  @Column({ length: 32 }) type!: "work" | "bounty" | "article";
  @Column({ length: 64 }) name!: string;
  @Column({ default: 0 }) sort!: number;
  @Column({ default: true }) enabled!: boolean;
}

@Entity("works")
export class Work {
  @PrimaryGeneratedColumn() id!: number;
  @ManyToOne(() => User, { eager: true }) author!: User;
  @Column() authorId!: number;
  @Column({ length: 100 }) title!: string;
  @Column({ length: 32 }) category!: string;
  @Column({ length: 100 }) summary!: string;
  @Column({ type: "text" }) content!: string;
  @Column() cover!: string;
  @Column() video!: string;
  @Column({ type: "simple-json", nullable: true }) screenshots!: string[];
  @Column({ nullable: true }) wechat?: string;
  @Column({ nullable: true }) phone?: string;
  @Column({ type: "simple-enum", enum: ReviewStatus, default: ReviewStatus.Pending }) status!: ReviewStatus;
  @Column({ nullable: true }) rejectReason?: string;
  @Column({ default: false }) pinned!: boolean;
  @Column({ default: false }) recommended!: boolean;
  @Column({ default: 0 }) views!: number;
  @Column({ default: 0 }) likes!: number;
  @Column({ default: 0 }) favorites!: number;
  @Column({ default: 0 }) contacts!: number;
  @CreateDateColumn() createdAt!: Date;
  @UpdateDateColumn() updatedAt!: Date;
}

@Entity("work_daily_views") @Unique(["workId", "date"])
export class WorkDailyView {
  @PrimaryGeneratedColumn() id!: number;
  @Column() workId!: number;
  @Column({ type: "date" }) date!: string;
  @Column({ default: 0 }) views!: number;
}

// 浏览去重：同一访客（登录用户 u:<id> 或匿名 ip:<ip>）当天对同一作品只记 1 次
@Entity("work_views") @Unique(["workId", "date", "visitor"])
export class WorkView {
  @PrimaryGeneratedColumn() id!: number;
  @Column() workId!: number;
  @Column({ type: "date" }) date!: string;
  @Column({ length: 64 }) visitor!: string;
  @CreateDateColumn() createdAt!: Date;
}

@Entity("work_interactions") @Unique(["userId", "workId", "type"])
export class WorkInteraction {
  @PrimaryGeneratedColumn() id!: number;
  @Column() userId!: number;
  @Column() workId!: number;
  @Column({ length: 16 }) type!: "like" | "favorite";
  @CreateDateColumn() createdAt!: Date;
}

@Entity("reviews")
export class Review {
  @PrimaryGeneratedColumn() id!: number;
  @Column() workId!: number;
  @ManyToOne(() => User, { eager: true }) user!: User;
  @Column() userId!: number;
  @Column({ type: "text" }) content!: string;
  @CreateDateColumn() createdAt!: Date;
}

@Entity("contact_records")
export class ContactRecord {
  @PrimaryGeneratedColumn() id!: number;
  @Column() workId!: number;
  @Column({ nullable: true }) userId?: number;
  @Column({ length: 16 }) channel!: "wechat" | "phone";
  @CreateDateColumn() createdAt!: Date;
}

@Entity("bounties")
export class Bounty {
  @PrimaryGeneratedColumn() id!: number;
  @ManyToOne(() => User, { eager: true }) publisher!: User;
  @Column() publisherId!: number;
  @Column({ length: 100 }) title!: string;
  @Column({ length: 32 }) category!: string;
  @Column({ type: "decimal", precision: 12, scale: 2 }) budget!: number;
  @Column({ type: "text" }) content!: string;
  @Column({ nullable: true }) wechat?: string;
  @Column({ nullable: true }) phone?: string;
  @Column({ type: "simple-enum", enum: ReviewStatus, default: ReviewStatus.Pending }) status!: ReviewStatus;
  @Column({ nullable: true }) rejectReason?: string;
  @CreateDateColumn() createdAt!: Date;
  @UpdateDateColumn() updatedAt!: Date;
}

@Entity("bounty_applications") @Unique(["bountyId", "applicantId"])
export class BountyApplication {
  @PrimaryGeneratedColumn() id!: number;
  @Column() bountyId!: number;
  @ManyToOne(() => User, { eager: true }) applicant!: User;
  @Column() applicantId!: number;
  @Column({ nullable: true }) message?: string;
  @Column({ nullable: true }) wechat?: string;
  @Column({ nullable: true }) phone?: string;
  @CreateDateColumn() createdAt!: Date;
}

@Entity("articles")
export class Article {
  @PrimaryGeneratedColumn() id!: number;
  @Column({ length: 150 }) title!: string;
  @Column({ length: 32 }) category!: string;
  @Column({ length: 200 }) summary!: string;
  @Column({ type: "text" }) content!: string;
  @Column({ type: "simple-json", nullable: true }) attachments!: { name: string; url: string }[];
  @Column({ default: true }) published!: boolean;
  @CreateDateColumn() createdAt!: Date;
  @UpdateDateColumn() updatedAt!: Date;
}

@Entity("site_settings")
export class SiteSetting {
  @PrimaryGeneratedColumn() id!: number;
  @Index({ unique: true }) @Column({ length: 64 }) key!: string;
  @Column({ type: "text" }) value!: string;
}

@Entity("video_jobs")
export class VideoJob {
  @PrimaryGeneratedColumn() id!: number;
  @Index() @Column() userId!: number;
  @Index() @Column({ type: "varchar", length: 16, default: VideoJobStatus.Queued }) status!: VideoJobStatus;
  @Column({ type: "varchar", length: 16 }) mode!: VideoJobMode;
  @Column({ length: 255 }) sourcePath!: string;
  @Column({ nullable: true, length: 255 }) outputPath?: string;
  @Column({ type: "bigint" }) originalSize!: number;
  @Column({ type: "bigint", nullable: true }) outputSize?: number;
  @Column({ default: 0 }) progress!: number;
  @Column({ default: 0 }) attempts!: number;
  @Column({ type: "text", nullable: true }) error?: string;
  @Column({ type: "datetime", nullable: true }) startedAt?: Date;
  @Column({ type: "datetime", nullable: true }) completedAt?: Date;
  @CreateDateColumn() createdAt!: Date;
  @UpdateDateColumn() updatedAt!: Date;
}
