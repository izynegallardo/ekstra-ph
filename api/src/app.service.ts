import { Injectable } from '@nestjs/common';

@Injectable()
export class AppService {
  getHello(): string {
    return `Ekstra API is running on port: ${process.env.API_PORT}`;
  }
}
