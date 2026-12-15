import { createHeadSideFade } from './head-outline.js';
export const SISTER_MOTION = {
  "revision": "round-2-anatomical-neck-final",
  "milky-white": {
    imageHeight: 1989,
    "head": {
      "pivot": [
        955,
        866
      ],
      "projectionCenter": [
        955,
        630
      ],
      "projectionScale": [
        1,
        1.04
      ],
      "fade": [
        820,
        980
      ],
      "edgeFeather": 60,
      "bodyBoundary": [
        [
          0,
          1850
        ],
        [
          400,
          1440
        ],
        [
          550,
          1100
        ],
        [
          610,
          1010
        ],
        [
          720,
          984
        ],
        [
          800,
          965
        ],
        [
          820,
          922
        ],
        [
          835,
          840
        ],
        [
          850,
          825
        ],
        [
          875,
          844
        ],
        [
          902,
          908
        ],
        [
          928,
          937
        ],
        [
          945,
          965
        ],
        [
          965,
          965
        ],
        [
          984,
          937
        ],
        [
          1010,
          908
        ],
        [
          1040,
          844
        ],
        [
          1065,
          825
        ],
        [
          1085,
          850
        ],
        [
          1100,
          946
        ],
        [
          1180,
          987
        ],
        [
          1300,
          996
        ],
        [
          1370,
          1150
        ],
        [
          1500,
          1540
        ],
        [
          1914,
          1989
        ]
      ],
      "tailFade": [
        1060,
        1460
      ],
      "maxFollowY": 980,
      "meshGuard": 8
    },
    "breath": {
      "anchor": [
        955,
        1700
      ],
      "scaleX": 0.012,
      "scaleY": 0.003,
      "lift": 2.5,
      "shoulderY": 1040,
      "chestY": 1350,
      "waistY": 1680,
      "topFade": [
        900,
        1050
      ],
      "bottomFade": [
        1810,
        1989
      ]
    }
  },
  "milky-black": {
    imageHeight: 2025,
    "head": {
      "pivot": [
        958,
        900
      ],
      "projectionCenter": [
        958,
        650
      ],
      "projectionScale": [
        1,
        1.08
      ],
      "fade": [
        855,
        1000
      ],
      "edgeFeather": 64,
      "bodyBoundary": [
        [
          0,
          1900
        ],
        [
          300,
          1480
        ],
        [
          450,
          1210
        ],
        [
          570,
          1010
        ],
        [
          720,
          1014
        ],
        [
          790,
          989
        ],
        [
          827,
          954
        ],
        [
          850,
          868
        ],
        [
          870,
          856
        ],
        [
          900,
          872
        ],
        [
          930,
          903
        ],
        [
          950,
          946
        ],
        [
          968,
          946
        ],
        [
          990,
          903
        ],
        [
          1020,
          872
        ],
        [
          1045,
          856
        ],
        [
          1068,
          868
        ],
        [
          1090,
          955
        ],
        [
          1130,
          990
        ],
        [
          1210,
          1020
        ],
        [
          1315,
          1032
        ],
        [
          1410,
          1260
        ],
        [
          1610,
          1670
        ],
        [
          1914,
          2025
        ]
      ],
      "tailFade": [
        1050,
        1510
      ],
      "maxFollowY": 1000,
      "meshGuard": 8
    },
    "breath": {
      "anchor": [
        958,
        1750
      ],
      "scaleX": 0.012,
      "scaleY": 0.003,
      "lift": 2.5,
      "shoulderY": 1080,
      "chestY": 1430,
      "waistY": 1730,
      "topFade": [
        950,
        1100
      ],
      "bottomFade": [
        1870,
        2025
      ]
    }
  }
};

// Host identity selects the anatomy; source rigs have no id of their own.
// Clone before tightening mesh cells so cached source geometry is untouched.
export function sisterMotionOptions(modelId, rig) {
  const isolatedMotion = SISTER_MOTION[modelId];
  if (!isolatedMotion?.head || !rig?.mesh) throw new Error('Unknown sister motion configuration');
  // A softly feathered facial silhouette keeps the reaction below the jaw.
  // The desktop's authored head projection still owns the face.
  const [cx, cy] = isolatedMotion.head.pivot;
  const chin = modelId === 'milky-white' ? 12 : 8;
  const guard = createHeadSideFade({ weightFeather: 165, weightOutline:
    [[-320,-750],[320,-750],[320,-185],[218,-45],[92,chin],[-92,chin],[-218,-45],[-320,-185]]
      .map(([x,y])=>[cx+x,cy+y]) });
  return { isolatedMotion: { ...isolatedMotion, faceGuard: guard }, rig: { ...rig, mesh: { ...rig.mesh, baseCell: 12,
    fine: { x0: 500, x1: 1430, y0: 475, y1: 1180, cell: 6 } } } };
}
