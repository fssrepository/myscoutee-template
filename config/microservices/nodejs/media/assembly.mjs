import { assets } from '../../../../base/domain/media/assets.mjs';
import { deleteBatch } from '../../../../base/domain/media/deletion.mjs';

export const modules = [assets];
export const jobs = { 'media-deletion': deleteBatch };
