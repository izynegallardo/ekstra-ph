import { Controller, Get, Param } from '@nestjs/common'
import { Public } from '../auth/decorators/public.decorator.js'
import { LocationsService } from './locations.service.js'

@Controller('locations')
export class LocationsController {
  constructor(private readonly locationsService: LocationsService) {}

  @Public()
  @Get('provinces')
  findProvinces() {
    return this.locationsService.findProvinces()
  }

  @Public()
  @Get('provinces/:provinceCode/cities')
  findCitiesByProvince(@Param('provinceCode') provinceCode: string) {
    return this.locationsService.findCitiesByProvince(provinceCode)
  }

  @Public()
  @Get('cities/:cityCode/barangays')
  findBarangaysByCity(@Param('cityCode') cityCode: string) {
    return this.locationsService.findBarangaysByCity(cityCode)
  }
}
