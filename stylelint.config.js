/** @type {import('stylelint').Config} */
export default {
  plugins: ['stylelint-no-unsupported-browser-features'],
  // A comment that switches the rule off must say what the fallback is, and must still be needed.
  reportDescriptionlessDisables: true,
  reportNeedlessDisables: true,
  rules: {
    // The browsers come from .browserslistrc.
    'plugin/no-unsupported-browser-features': [
      true,
      {
        severity: 'error',
        // Without this every "overflow" is reported: Safari 15.4 lacks one rarely used value of it.
        ignorePartialSupport: true,
        ignore: [
          'css-nesting', // the build flattens nesting for this floor
          'css-media-range-syntax', // the build rewrites these to min-width and max-width
          'css-touch-action', // reported for desktop Safari in every version; iPhone and iPad have had it since 9.3
        ],
      },
    ],
  },
};
