const React = require('react');
module.exports = { __esModule: true, default: React.forwardRef(function Img({ src, alt, fill, priority, quality, placeholder, blurDataURL, loader, unoptimized, ...rest }, ref) { return React.createElement('img', { src: typeof src === 'string' ? src : src && src.src, alt, ref, ...rest }); }) };
