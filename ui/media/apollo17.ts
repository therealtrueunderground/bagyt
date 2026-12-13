import src from './apollo17-earth.jpg'

// NASA Earth Observatory, original 540px JPEG rendition of the 7 Dec 1972 photograph.
// https://assets.science.nasa.gov/dynamicimage/assets/science/esd/eo/images/imagerecords/1000/1133/AS17-148-22727_lrg.jpg?fit=clip&h=540&w=540
// SHA-256 abd85fa8a10f016f5bb8fdc154d9f72e41ef11197d95953a7fcfa41bc8c7c810
// Educational use with acknowledgement. Not a logo, endorsement or promotional asset.
export const apollo17 = {
  src, width: 540, height: 540,
  credit: 'NASA Johnson Space Center · Apollo 17 · AS17-148-22727',
  source: 'https://science.nasa.gov/earth/earth-observatory/the-blue-marble-from-apollo-17-1133/',
  policy: 'https://www.nasa.gov/nasa-brand-center/images-and-media/',
  alt: {
    ru: 'Земля с борта «Аполлона-17». Видны Африка, Мадагаскар и льды Антарктиды.',
    kk: '«Аполлон-17» кемесінен түсірілген Жер. Африка, Мадагаскар және Антарктида мұздары көрінеді.'
  }
} as const
