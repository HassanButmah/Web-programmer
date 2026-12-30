/** @type {import('next').NextConfig} */
const nextConfig = {
  outputFileTracingRoot:process.cwd(),
  serverExternalPackages:['express','multer','sharp','@prisma/client'],
  images: {
    remotePatterns: [
      { protocol: 'https', hostname: 'res.cloudinary.com' },
      { protocol: 'https', hostname: 'picsum.photos' },
    ],
  },
};

export default nextConfig;
