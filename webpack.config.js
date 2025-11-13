const path = require('path');
const glob = require('glob');
const MiniCssExtractPlugin = require('mini-css-extract-plugin');
const CssMinimizerPlugin = require('css-minimizer-webpack-plugin');
const TerserPlugin = require('terser-webpack-plugin');
const { RawSource } = require('webpack-sources');
const VirtualModulesPlugin = require('webpack-virtual-modules');

function getEntries() {
  const jsEntries = glob.sync('./dev/**/*.js').reduce((acc, filePath) => {
    const fileName = path.basename(filePath, '.js');
    const basename = path.basename(filePath);
    if (!(basename.startsWith('_') && basename.endsWith('.entry.js'))) {
      acc[fileName] = path.resolve(__dirname, filePath);
    }
    return acc;
  }, {});

  const scssEntries = glob.sync('./dev/**/*.scss').reduce((acc, filePath) => {
    const fileName = path.basename(filePath, '.scss');
    const virtualEntryPath = path.join(path.dirname(filePath), `_${fileName}.entry.js`);
    const scssEntryName = jsEntries[fileName] ? `${fileName}-css` : fileName;
    acc[scssEntryName] = path.resolve(__dirname, virtualEntryPath);
    return acc;
  }, {});

  return { entries: { ...jsEntries, ...scssEntries }, scssEntries };
}

module.exports = (env, argv) => {
  const isProduction = argv.mode === 'production';
  const { entries, scssEntries } = getEntries();

  // Create virtual modules for SCSS entries
  // This needs to be recreated on each build to detect changes
  const virtualModules = {};
  Object.keys(scssEntries).forEach(scssEntryName => {
    const originalFileName = scssEntryName.replace(/-css$/, '');
    const scssPath = glob.sync(`./dev/**/${originalFileName}.scss`)[0];
    if (scssPath) {
      const virtualEntryPath = entries[scssEntryName];
      const scssAbsolutePath = path.resolve(__dirname, scssPath);
      const scssRelativePath = path.relative(path.dirname(virtualEntryPath), scssAbsolutePath);
      const webpackPath = scssRelativePath.replace(/\\/g, '/');
      const importPath = webpackPath.startsWith('.') ? webpackPath : './' + webpackPath;
      virtualModules[virtualEntryPath] = `import '${importPath}';`;
    }
  });

  return {
    entry: entries,

    // Improve watch mode for better change detection
    watchOptions: {
      ignored: /node_modules/,
      aggregateTimeout: 300,
      poll: 1000,
    },

    output: {
      filename: '[name].js',
      path: path.resolve(__dirname, 'assets'),
      clean: false,
      iife: false,
    },

    module: {
      rules: [
        {
          test: /\.scss$/,
          use: [
            MiniCssExtractPlugin.loader,
            {
              loader: 'css-loader',
              options: {
                sourceMap: false,
              },
            },
            {
              loader: 'postcss-loader',
              options: {
                sourceMap: false,
              },
            },
            {
              loader: 'sass-loader',
              options: {
                sourceMap: false,
              },
            },
          ],
        },
        {
          test: /\.js$/,
          exclude: /node_modules/,
          use: {
            loader: 'babel-loader',
          },
        },
      ],
    },

    plugins: [
      new VirtualModulesPlugin(virtualModules),
      new MiniCssExtractPlugin({
        filename: '[name].css',
        ignoreOrder: true,
      }),
      {
        apply: compiler => {
          compiler.hooks.compilation.tap('RemoveCssOnlyJsFiles', compilation => {
            compilation.hooks.processAssets.tap(
              {
                name: 'RemoveCssOnlyJsFiles',
                stage: compilation.PROCESS_ASSETS_STAGE_REPORT,
              },
              assets => {
                const scssEntryNames = Object.keys(entries).filter(entryName => {
                  const entryPath = entries[entryName];
                  return (
                    entryPath &&
                    path.basename(entryPath).startsWith('_') &&
                    entryPath.endsWith('.entry.js')
                  );
                });

                scssEntryNames.forEach(scssEntryName => {
                  const jsAssetName = `${scssEntryName}.js`;
                  const cssAssetName = `${scssEntryName}.css`;

                  if (assets[jsAssetName]) {
                    delete assets[jsAssetName];
                  }

                  if (scssEntryName.endsWith('-css') && assets[cssAssetName]) {
                    const newCssName = scssEntryName.replace(/-css$/, '') + '.css';
                    assets[newCssName] = assets[cssAssetName];
                    delete assets[cssAssetName];
                  }

                  const mapAssetName = `${scssEntryName}.js.map`;
                  if (assets[mapAssetName]) {
                    delete assets[mapAssetName];
                  }
                });
              }
            );
          });
        },
      },
      {
        apply: compiler => {
          compiler.hooks.compilation.tap('RemoveComments', compilation => {
            compilation.hooks.processAssets.tap(
              {
                name: 'RemoveComments',
                stage: compilation.PROCESS_ASSETS_STAGE_REPORT,
              },
              assets => {
                Object.keys(assets).forEach(assetName => {
                  if (assetName.endsWith('.css')) {
                    const asset = assets[assetName];
                    let source = asset.source();
                    source = source.replace(/\/\*![\s\S]*?\*\/\s*/g, '');
                    assets[assetName] = new RawSource(source);
                  } else if (assetName.endsWith('.js')) {
                    const asset = assets[assetName];
                    let source = asset.source();
                    source = source.replace(/\/\*![\s\S]*?\*\/\s*/g, '');
                    source = source.replace(/\/\*+\/\s*/g, '');
                    source = source.replace(/\/\*+\*\/\s*/g, '');
                    source = source.replace(/\/\/\s*webpackBootstrap[^\n]*/g, '');
                    source = source.replace(/^\(\(\)\s*=>\s*\{[\s\n]*/, '');
                    source = source.replace(/^\(function\s*\(\)\s*\{[\s\n]*/, '');
                    source = source.replace(/[\s\n]*\}\)\(\)[\s\n]*;?\s*$/g, '');
                    source = source.replace(/[\s\n]*\}\);?\s*$/g, '');
                    source = source.replace(/[\s\n]*\/\*\*\*\*\*\*\/\s*\}\)[\s\n]*;?\s*$/g, '');
                    source = source.replace(/[\s\n]*;[\s\n]*;?\s*$/g, '');
                    assets[assetName] = new RawSource(source.trim());
                  }
                });
              }
            );
          });
        },
      },
    ],

    optimization: {
      minimize: isProduction,
      minimizer: [
        new TerserPlugin({
          terserOptions: {
            compress: {
              drop_console: false,
            },
            format: {
              comments: false,
            },
          },
          extractComments: false,
        }),
        new CssMinimizerPlugin(),
      ],
    },

    mode: argv.mode || 'development',
    devtool: false,

    // Disable caching in development for better change detection
    cache: isProduction ? undefined : false,

    resolve: {
      modules: ['node_modules'],
      extensions: ['.js', '.json', '.scss', '.css'],
    },
  };
};
