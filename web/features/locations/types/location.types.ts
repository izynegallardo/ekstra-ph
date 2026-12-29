export interface ProvinceOption {
  code: string
  name: string
  regionCode: string
  isNcr: boolean
}

export interface CityOption {
  code: string
  name: string
  provinceCode: string
  isCity: boolean
  isMunicipality: boolean
}

export interface BarangayOption {
  code: string
  name: string
  cityCode: string
}

export interface ApproximateLocationCoordinates {
  latitude: number
  longitude: number
  city?: string
}
