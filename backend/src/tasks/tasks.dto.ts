import { PartialType } from '@nestjs/mapped-types';
import { Transform } from 'class-transformer';
import { ArrayNotEmpty, ArrayUnique, IsArray, IsBoolean, IsDateString, IsEnum, IsNotEmpty, IsString, IsUUID, Matches, MaxLength, ValidateIf } from 'class-validator';
import { Priority } from '../generated/prisma/enums';

export class CreateTaskDto {
  @Transform(({ value }) => typeof value === 'string' ? value.trim() : value)
  @IsString()
  @IsNotEmpty()
  @MaxLength(140)
  title!: string;

  @ValidateIf((dto, value) => dto.disciplineId === undefined || value !== undefined)
  @Transform(({ value }) => typeof value === 'string' ? value.trim() : value)
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  subject?: string;

  @ValidateIf((_, value) => value !== undefined)
  @IsUUID('4')
  disciplineId?: string;

  @ValidateIf((_, value) => value !== undefined)
  @Transform(({ value }) => typeof value === 'string' ? value.trim() : value)
  @IsString()
  @MaxLength(2000)
  description?: string;

  @Matches(/^(?!0000)\d{4}-\d{2}-\d{2}$/)
  @IsDateString({ strict: true })
  deadline!: string;

  @ValidateIf((_, value) => value !== undefined)
  @IsEnum(Priority)
  priority?: Priority;

  @Transform(({ value }) => Array.isArray(value) ? value.map((id) => typeof id === 'string' ? id.toLowerCase() : id) : value)
  @IsArray()
  @ArrayNotEmpty()
  @ArrayUnique()
  @IsUUID('4', { each: true })
  groupIds!: string[];
}

export class UpdateTaskDto extends PartialType(CreateTaskDto, { skipNullProperties: false }) {}

export class TaskCompletionDto {
  @IsBoolean()
  completed!: boolean;
}
