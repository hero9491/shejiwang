import { IsArray, IsBoolean, IsIn, IsNotEmpty, IsNumber, IsOptional, IsString, MaxLength, Min, ArrayMaxSize } from "class-validator";

export class LoginDto {
  @IsString() @IsNotEmpty() username!: string;
  @IsString() @IsNotEmpty() password!: string;
}

export class RegisterDto extends LoginDto {
  @IsOptional() @IsString() @MaxLength(64) nickname?: string;
}

export class WorkDto {
  @IsString() @IsNotEmpty() @MaxLength(100) title!: string;
  @IsString() @IsNotEmpty() category!: string;
  @IsString() @IsNotEmpty() @MaxLength(100) summary!: string;
  @IsString() @IsNotEmpty() content!: string;
  @IsString() @IsNotEmpty() cover!: string;
  @IsString() @IsNotEmpty() video!: string;
  @IsOptional() @IsArray() @ArrayMaxSize(5) screenshots?: string[];
  @IsOptional() @IsString() wechat?: string;
  @IsOptional() @IsString() phone?: string;
}
export class AdminWorkDto extends WorkDto {
  @IsNumber() authorId!: number;
  @IsOptional() @IsIn(["pending", "published", "rejected", "offline"]) status?: string;
}

export class BountyDto {
  @IsString() @IsNotEmpty() @MaxLength(100) title!: string;
  @IsString() @IsNotEmpty() category!: string;
  @IsNumber() @Min(0) budget!: number;
  @IsString() @IsNotEmpty() content!: string;
  @IsOptional() @IsString() wechat?: string;
  @IsOptional() @IsString() phone?: string;
}

export class ArticleDto {
  @IsString() @IsNotEmpty() @MaxLength(150) title!: string;
  @IsString() @IsNotEmpty() category!: string;
  @IsString() @IsNotEmpty() @MaxLength(200) summary!: string;
  @IsString() @IsNotEmpty() content!: string;
  @IsOptional() @IsArray() attachments?: { name: string; url: string }[];
  @IsOptional() @IsBoolean() published?: boolean;
}

export class CategoryDto {
  @IsIn(["work", "bounty", "article"]) type!: "work" | "bounty" | "article";
  @IsString() @IsNotEmpty() @MaxLength(64) name!: string;
  @IsOptional() @IsNumber() @Min(0) sort?: number;
}
