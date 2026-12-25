#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Vyrobi data/cz-mrizka.bin: zpresneni S-JTSK a vyskova plocha CR-2005 pro js/souradnice-cz.js.

Vstup (nejsou v repu, kazda pod 1 MB): https://cdn.proj.org/ — zdroj CUZK, licence CC BY 4.0
    cz_cuzk_table_-y-x_3_v1710.tif   ETRS89 -> S-JTSK (tabulka oprav Krovaka)
    cz_cuzk_CR-2005.tif              kvazigeoid nad elipsoidem GRS80
Pouziti:  python scripts/gen_cz_mrizka.py slozka/s/mrizkami   (potrebuje pyproj, numpy, Pillow)

Vystup: int16 little-endian, uzly po 0,04 stupne sirky (48,50-51,10) a 0,06 stupne delky (12,00-18,90),
po radcich od jihu; v uzlu tri cisla v mm: oprava 1. a 2. souradnice proti vzorci s +towgs84, vyska - 42 m.
"""
import os
import sys

import numpy as np
from PIL import Image
from pyproj import CRS, Transformer, datadir
from pyproj.transformer import TransformerGroup

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
APP = ('+proj=krovak +lat_0=49.5 +lon_0=24.83333333333333 +alpha=30.28813972222222 +k=0.9999 +x_0=0 +y_0=0 '
       '+ellps=bessel +towgs84=570.8,85.7,462.8,4.998,1.587,5.261,3.56 +units=m +no_defs')


def main(src):
    datadir.append_data_dir(src)
    app = Transformer.from_crs('EPSG:4326', CRS.from_proj4(APP), always_xy=True)
    pres = [t for t in TransformerGroup('EPSG:4258', 'EPSG:5514', always_xy=True).transformers if 'gridshift' in t.definition][0]
    L, B = np.meshgrid(12.0 + np.arange(116) * 0.06, 48.5 + np.arange(66) * 0.04)
    e, n = pres.transform(L.ravel(), B.ravel())
    a, b = app.transform(L.ravel(), B.ravel())
    d = np.stack([(e - a).reshape(L.shape), (n - b).reshape(L.shape)], -1)
    d[~np.isfinite(d) | (np.abs(d) > 20)] = np.nan
    im = Image.open(os.path.join(src, 'cz_cuzk_CR-2005.tif'))
    g = np.array(im).astype(float)
    lo, la = im.tag_v2[33922][3:5]
    dlo, dla = im.tag_v2[33550][:2]
    j, i = (L - lo) / dlo, (la - B) / dla
    i0, j0 = np.floor(i).astype(int), np.floor(j).astype(int)
    fi, fj = i - i0, j - j0
    h = g[i0, j0] * (1 - fi) * (1 - fj) + g[i0, j0 + 1] * (1 - fi) * fj + g[i0 + 1, j0] * fi * (1 - fj) + g[i0 + 1, j0 + 1] * fi * fj
    v = np.concatenate([d, (h - 42)[..., None]], -1)
    out = np.where(np.isfinite(v), np.round(np.nan_to_num(v) * 1000), -32768).astype('<i2').tobytes()
    with open(os.path.join(ROOT, 'data', 'cz-mrizka.bin'), 'wb') as f:
        f.write(out)
    print('data/cz-mrizka.bin: %d B, uzlu bez opravy polohy: %d' % (len(out), int(np.isnan(d[..., 0]).sum())))


if __name__ == '__main__':
    main(os.path.abspath(sys.argv[1]))
