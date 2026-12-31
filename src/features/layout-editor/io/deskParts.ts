/**
 * Everything a desk needs, behind one import(): with an import() for each, the build counts deskScene as shared by two
 * chunks and puts it into the first load (codeSplitting in vite.config.ts).
 */
export * as deskScene from '../../../core/rendering/deskScene'
export * as deskVisual from '../rendering/DeskVisual'
export * as deskPictures from './deskPictures'
