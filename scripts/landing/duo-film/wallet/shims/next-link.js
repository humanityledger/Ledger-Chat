const React = require('react');
module.exports = { __esModule: true, default: React.forwardRef(function Link({ href, prefetch, replace, scroll, shallow, locale, ...rest }, ref) { return React.createElement('a', { href: typeof href === 'string' ? href : '#', ref, ...rest }); }) };
