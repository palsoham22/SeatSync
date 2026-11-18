import { ApiProperty } from '@nestjs/swagger';

export class SafeUserDto {
  @ApiProperty({ example: '123e4567-e89b-12d3-a456-426614174000', description: 'User unique ID' })
  id: string;

  @ApiProperty({ example: 'John Doe', description: 'Full name' })
  name: string;

  @ApiProperty({ example: 'user@seatsync.local', description: 'Email address' })
  email: string;

  @ApiProperty({ example: 'USER', description: 'Role assigned to the user' })
  role: string;

  @ApiProperty({ example: '2026-11-18T12:00:00.000Z', description: 'Account creation date' })
  createdAt: Date;
}

export class AuthResponseDto {
  @ApiProperty({
    example: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...',
    description: 'Signed JWT Bearer access token',
  })
  accessToken: string;

  @ApiProperty({ type: SafeUserDto, description: 'Authenticated user profile' })
  user: SafeUserDto;
}
