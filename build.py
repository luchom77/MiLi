import pathlib
src = pathlib.Path('src/app.html').read_text()
three = pathlib.Path('node_modules/three/build/three.min.js').read_text()
geo = pathlib.Path('src/geometry.js').read_text() + '\n' + pathlib.Path('src/wood.js').read_text()
pdfjs = pathlib.Path('node_modules/pdfjs-dist/legacy/build/pdf.min.js').read_text()
worker = pathlib.Path('node_modules/pdfjs-dist/legacy/build/pdf.worker.js').read_text()
# --- patch: keep spot colour (Separation / DeviceN) names and report them in the operator list ---
a1 = '''          const tintFn = pdfFunctionFactory.create(cs[3]);
          return new AlternateCS(numComps, baseCS, tintFn);'''
b1 = '''          const tintFn = pdfFunctionFactory.create(cs[3]);
          const __alt = new AlternateCS(numComps, baseCS, tintFn);
          __alt.spotNames = (Array.isArray(name) ? name : [name]).map(n => n && n.name !== undefined ? n.name : String(n));
          return __alt;'''
a2 = '''            cs = stateManager.state.strokeColorSpace;
            if (cs.name === "Pattern") {
              next(self.handleColorN(operatorList, _util.OPS.setStrokeColorN, args, cs, patterns, resources, task, localColorSpaceCache, localTilingPatternCache, localShadingPatternCache));
              return;
            }
            args = cs.getRgb(args, 0);'''
b2 = '''            cs = stateManager.state.strokeColorSpace;
            if (cs.name === "Pattern") {
              next(self.handleColorN(operatorList, _util.OPS.setStrokeColorN, args, cs, patterns, resources, task, localColorSpaceCache, localTilingPatternCache, localShadingPatternCache));
              return;
            }
            if (cs.spotNames) {
              const __n = cs.spotNames.filter((nm, i) => nm !== "None" && (args[i] === undefined || args[i] > 0));
              operatorList.addOp(_util.OPS.setStrokeColorSpace, [__n.length ? __n.join("+") : null]);
            }
            args = cs.getRgb(args, 0);'''
for a, bb in ((a1, b1), (a2, b2)):
    assert worker.count(a) == 1, a[:40]
    worker = worker.replace(a, bb)
imps = pathlib.Path('src/importers.js').read_text()
inks = pathlib.Path('src/inks.js').read_text()
fold = pathlib.Path('src/fold3d.js').read_text()
fbx = pathlib.Path('src/fbx.js').read_text()
out = src.replace('<script>/*THREE*/</script>', '<script>\n' + three + '\n</script>').replace('<script>/*GEOMETRY*/</script>', '<script>\n' + geo + '\n</script>').replace('<script>/*PDFJS*/</script>', '<script>\n' + pdfjs + '\n</script>').replace('/*PDFWORKER*/', worker).replace('<script>/*IMPORTERS*/</script>', '<script>\n' + imps + '\n</script>').replace('<script>/*INKS*/</script>', '<script>\n' + inks + '\n</script>').replace('<script>/*FOLD*/</script>', '<script>\n' + fold + '\n</script>').replace('<script>/*FBX*/</script>', '<script>\n' + fbx + '\n</script>')
pathlib.Path('dist').mkdir(exist_ok=True)
pathlib.Path('dist/BoxLibrary.html').write_text(out)
pathlib.Path('index.html').write_text(out)   # the page GitHub Pages serves
print(len(out))
