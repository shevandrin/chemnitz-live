export type GeolocationErrorKind =
  | 'denied'
  | 'unavailable'
  | 'timeout'
  | 'unsupported'

export class GeolocationAdapterError extends Error {
  readonly kind: GeolocationErrorKind

  constructor(kind: GeolocationErrorKind, message: string) {
    super(message)
    this.name = 'GeolocationAdapterError'
    this.kind = kind
  }
}

export interface LocationCoordinates {
  latitude: number
  longitude: number
}

export interface GeolocationAdapter {
  getCurrentPosition(): Promise<LocationCoordinates>
}

type GeolocationLike = Pick<Geolocation, 'getCurrentPosition'>

function errorForPosition(error: GeolocationPositionError): GeolocationAdapterError {
  switch (error.code) {
    case 1:
      return new GeolocationAdapterError(
        'denied',
        'Der Zugriff auf den Standort wurde verweigert.',
      )
    case 3:
      return new GeolocationAdapterError(
        'timeout',
        'Die Standortermittlung hat zu lange gedauert.',
      )
    case error.POSITION_UNAVAILABLE:
    default:
      return new GeolocationAdapterError(
        'unavailable',
        'Der aktuelle Standort ist nicht verfügbar.',
      )
  }
}

export function createGeolocationAdapter(
  geolocation?: GeolocationLike,
): GeolocationAdapter {
  return {
    getCurrentPosition() {
      const source = geolocation ??
        (typeof navigator !== 'undefined' ? navigator.geolocation : undefined)

      if (source === undefined) {
        return Promise.reject(
          new GeolocationAdapterError(
            'unsupported',
            'Dieser Browser unterstützt keine Standortermittlung.',
          ),
        )
      }

      return new Promise<LocationCoordinates>((resolve, reject) => {
        source.getCurrentPosition(
          (position) => {
            resolve({
              latitude: position.coords.latitude,
              longitude: position.coords.longitude,
            })
          },
          (error) => reject(errorForPosition(error)),
          { enableHighAccuracy: false, maximumAge: 0, timeout: 10_000 },
        )
      })
    },
  }
}
