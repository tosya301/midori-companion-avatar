export const SWIMSUIT_MOTION = {
  imageHeight: 1536,
  "head": {
    "pivot": [
      522,
      715
    ],
    "projectionCenter": [
      522,
      550
    ],
    "projectionScale": [
      0.64,
      0.64
    ],
    "fade": [
      690,
      775
    ],
    "tailFade": [
      800,
      1000
    ],
    "meshRadius": 6,
    "edgeFeather": 32,
    "meshGuard": 6,
    "maxFollowY": 790,
    "bodyBoundary": [
      [
        0,
        820
      ],
      [
        300,
        805
      ],
      [
        360,
        788
      ],
      [
        400,
        778
      ],
      [
        430,
        772
      ],
      [
        456,
        752
      ],
      [
        467,
        738
      ],
      [
        480,
        736
      ],
      [
        570,
        736
      ],
      [
        582,
        750
      ],
      [
        600,
        762
      ],
      [
        624,
        775
      ],
      [
        654,
        784
      ],
      [
        714,
        791
      ],
      [
        780,
        820
      ],
      [
        1024,
        900
      ]
    ]
  },
  torso: {
    centerX: 522,
    shoulderY: 805,
    seatY: 1470,
    travelX: 12,
    liftY: 3.2,
    bankDegrees: .52,
    lagSeconds: .13,
  },
  "breath": {
    "anchor": [
      522,
      1390
    ],
    "scaleX": 0.012,
    "scaleY": 0.003,
    "lift": 1.2,
    "shoulderY": 824,
    "chestY": 1040,
    "waistY": 1290,
    "topFade": [
      735,
      860
    ],
    "bottomFade": [
      1400,
      1488
    ]
  }
};
export const SWIMSUIT_MESH = { baseCell: 12, fine: { x0: 270, x1: 810, y0: 470, y1: 900, cell: 6 } };

// Use only the accepted swimsuit anatomy; keep cached rig/eye meshes intact.
export function swimsuitMotionOptions(modelId, rig) {
  if (modelId !== 'swimsuit' || !rig?.mesh) throw new Error('Unknown swimsuit motion configuration');
  return { isolatedMotion: SWIMSUIT_MOTION, repairHairSeam: true,
    rig: { ...rig, mesh: { ...rig.mesh, ...SWIMSUIT_MESH, fine: { ...SWIMSUIT_MESH.fine } } } };
}
