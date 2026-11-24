import { IsNotEmpty, IsString, IsOptional, IsEmail, MinLength, IsEnum, IsArray, IsNumber, Matches } from 'class-validator';
import { Role } from '@prisma/client';

export class CreateAuthDto {
    @IsString()
    @IsNotEmpty()
    fullName: string;

    @IsString()
    @Matches(/^(\+63|0)9\d{9}$/, {
        message: 'phone must be a valid Philippine mobile number (e.g. 09171234567 or +639171234567)',
    })
    phone: string;

    @IsEmail()
    @IsOptional()
    email?: string;

    @IsString()
    @MinLength(3)
    password: string;

    @IsString()
    @IsOptional()
    house_number?: string;

    @IsString()
    @IsOptional()
    street?: string;

    @IsString()
    @IsNotEmpty()
    barangay: string;

    @IsString()
    @IsNotEmpty()
    city: string;

    @IsString()
    @IsOptional()
    province: string;

    @IsNumber()
    @IsOptional()
    latitude?: number;

    @IsNumber()
    @IsOptional()
    longitude?: number;

    @IsArray()
    @IsEnum(Role, { each: true })
    @IsOptional()
    roles?: Role[];
}