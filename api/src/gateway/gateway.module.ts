import { forwardRef, Global, Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module.js";
import { EventsGateway } from "./events.gateway.js";
import { ChatModule } from "../chat/chat.module.js";

@Global()
@Module({
  imports: [AuthModule, forwardRef(() => ChatModule)],
  providers: [EventsGateway],
  exports: [EventsGateway]
})
export class GatewayModule { }