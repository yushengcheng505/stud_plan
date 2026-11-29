import { Transform } from 'class-transformer';
import { IsString, Length, Matches } from 'class-validator';

export class CredentialsDto {
  @Transform(({ value }) => typeof value === 'string' ? value.trim().toLowerCase() : value)
  @Matches(/^[a-z0-9._-]{3,32}$/)
  login!: string;

  @IsString()
  @Length(8, 128)
  password!: string;
}
