import sharp from 'sharp';
import {prisma} from '../lib/prisma';
export async function uploadImages(files:Express.Multer.File[]) {
  const images=await Promise.all(files.map(file=>sharp(file.buffer,{limitInputPixels:24000000}).rotate().resize(1280,1280,{fit:'inside',withoutEnlargement:true}).webp({quality:78}).toBuffer()));
  return prisma.$transaction(images.map(bytes=>prisma.photo.create({data:{bytes:new Uint8Array(bytes)},select:{id:true}}))).then(rows=>rows.map(r=>'/api/photo/'+r.id));
}
