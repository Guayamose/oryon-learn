// Salida de la rejilla experimental de p12-l04: Pons, red de p12-l03 y búsquedas completas.
export type GridRun = { c_puct: number; batch_size: number; visits: number[]; root_evaluations: number; leaf_evaluations: number; terminal_simulations: number; network_calls: number };
export type Case = { sequence: number[]; prior: number[]; value: number; values: (number | null)[]; uct_visits: number[]; uct_seed: number; puct_grid: GridRun[] };
export type GridData = { source: string; simulations: number; uct_c: number; virtual_loss: number; noise_fraction: number; cases: Case[]; selection: { method: string; shuffle_seed: number; examined_nonwinning: number; depths: number[]; exploratory: boolean } };
export const grid: GridData = {
  "source": "dataset Pons de p12-l02, revisado 70d868ee534df1e2c6213b22daeae36d4ad73cc5",
  "simulations": 200,
  "uct_c": 1.4,
  "virtual_loss": 1,
  "noise_fraction": 0,
  "cases": [
    {
      "sequence": [
        0,
        1,
        5,
        5,
        6,
        6,
        5,
        1,
        0,
        2,
        1,
        0,
        5,
        0,
        2,
        5,
        5,
        3,
        4,
        1,
        6,
        6,
        2
      ],
      "prior": [
        0.06612231555359008,
        0.07950776348687989,
        0.0902642529461461,
        0.5003755564423601,
        0.15376828727092454,
        0,
        0.1099618243000993
      ],
      "value": -0.16021223366260529,
      "values": [
        1,
        -1,
        1,
        -1,
        1,
        null,
        -1
      ],
      "uct_visits": [
        30,
        22,
        14,
        32,
        75,
        0,
        27
      ],
      "uct_seed": 120400,
      "puct_grid": [
        {
          "c_puct": 0.5,
          "batch_size": 1,
          "visits": [
            1,
            1,
            50,
            143,
            4,
            0,
            1
          ],
          "root_evaluations": 1,
          "leaf_evaluations": 164,
          "terminal_simulations": 36,
          "network_calls": 165
        },
        {
          "c_puct": 0.5,
          "batch_size": 4,
          "visits": [
            1,
            1,
            1,
            192,
            4,
            0,
            1
          ],
          "root_evaluations": 1,
          "leaf_evaluations": 131,
          "terminal_simulations": 69,
          "network_calls": 34
        },
        {
          "c_puct": 0.5,
          "batch_size": 8,
          "visits": [
            1,
            1,
            2,
            193,
            2,
            0,
            1
          ],
          "root_evaluations": 1,
          "leaf_evaluations": 96,
          "terminal_simulations": 104,
          "network_calls": 16
        },
        {
          "c_puct": 0.5,
          "batch_size": 16,
          "visits": [
            1,
            1,
            2,
            192,
            3,
            0,
            1
          ],
          "root_evaluations": 1,
          "leaf_evaluations": 109,
          "terminal_simulations": 91,
          "network_calls": 13
        },
        {
          "c_puct": 1,
          "batch_size": 1,
          "visits": [
            1,
            1,
            82,
            105,
            4,
            0,
            7
          ],
          "root_evaluations": 1,
          "leaf_evaluations": 187,
          "terminal_simulations": 13,
          "network_calls": 188
        },
        {
          "c_puct": 1,
          "batch_size": 4,
          "visits": [
            1,
            1,
            1,
            194,
            2,
            0,
            1
          ],
          "root_evaluations": 1,
          "leaf_evaluations": 104,
          "terminal_simulations": 96,
          "network_calls": 28
        },
        {
          "c_puct": 1,
          "batch_size": 8,
          "visits": [
            1,
            1,
            2,
            193,
            2,
            0,
            1
          ],
          "root_evaluations": 1,
          "leaf_evaluations": 106,
          "terminal_simulations": 94,
          "network_calls": 16
        },
        {
          "c_puct": 1,
          "batch_size": 16,
          "visits": [
            1,
            1,
            7,
            188,
            2,
            0,
            1
          ],
          "root_evaluations": 1,
          "leaf_evaluations": 117,
          "terminal_simulations": 83,
          "network_calls": 13
        },
        {
          "c_puct": 1.5,
          "batch_size": 1,
          "visits": [
            57,
            5,
            10,
            116,
            5,
            0,
            7
          ],
          "root_evaluations": 1,
          "leaf_evaluations": 164,
          "terminal_simulations": 36,
          "network_calls": 165
        },
        {
          "c_puct": 1.5,
          "batch_size": 4,
          "visits": [
            1,
            1,
            11,
            178,
            4,
            0,
            5
          ],
          "root_evaluations": 1,
          "leaf_evaluations": 134,
          "terminal_simulations": 66,
          "network_calls": 35
        },
        {
          "c_puct": 1.5,
          "batch_size": 8,
          "visits": [
            1,
            1,
            2,
            192,
            3,
            0,
            1
          ],
          "root_evaluations": 1,
          "leaf_evaluations": 110,
          "terminal_simulations": 90,
          "network_calls": 16
        },
        {
          "c_puct": 1.5,
          "batch_size": 16,
          "visits": [
            1,
            1,
            5,
            189,
            3,
            0,
            1
          ],
          "root_evaluations": 1,
          "leaf_evaluations": 116,
          "terminal_simulations": 84,
          "network_calls": 13
        },
        {
          "c_puct": 2,
          "batch_size": 1,
          "visits": [
            71,
            5,
            4,
            109,
            5,
            0,
            6
          ],
          "root_evaluations": 1,
          "leaf_evaluations": 141,
          "terminal_simulations": 59,
          "network_calls": 142
        },
        {
          "c_puct": 2,
          "batch_size": 4,
          "visits": [
            7,
            5,
            4,
            173,
            5,
            0,
            6
          ],
          "root_evaluations": 1,
          "leaf_evaluations": 146,
          "terminal_simulations": 54,
          "network_calls": 38
        },
        {
          "c_puct": 2,
          "batch_size": 8,
          "visits": [
            1,
            1,
            1,
            191,
            3,
            0,
            3
          ],
          "root_evaluations": 1,
          "leaf_evaluations": 98,
          "terminal_simulations": 102,
          "network_calls": 15
        },
        {
          "c_puct": 2,
          "batch_size": 16,
          "visits": [
            1,
            1,
            3,
            188,
            4,
            0,
            3
          ],
          "root_evaluations": 1,
          "leaf_evaluations": 103,
          "terminal_simulations": 97,
          "network_calls": 12
        }
      ]
    },
    {
      "sequence": [
        1,
        5,
        4,
        3,
        3,
        4,
        5,
        3,
        3,
        0,
        6,
        4,
        4,
        3,
        5,
        3,
        4,
        4,
        6,
        2
      ],
      "prior": [
        0.050105508753057304,
        0.16502541347682845,
        0.11515850821998569,
        0,
        0,
        0.22276115913906136,
        0.4469494104110672
      ],
      "value": 0.9926723837852478,
      "values": [
        1,
        1,
        -1,
        null,
        null,
        1,
        1
      ],
      "uct_visits": [
        26,
        55,
        3,
        0,
        0,
        85,
        31
      ],
      "uct_seed": 120401,
      "puct_grid": [
        {
          "c_puct": 0.5,
          "batch_size": 1,
          "visits": [
            0,
            61,
            87,
            0,
            0,
            1,
            51
          ],
          "root_evaluations": 1,
          "leaf_evaluations": 160,
          "terminal_simulations": 40,
          "network_calls": 161
        },
        {
          "c_puct": 0.5,
          "batch_size": 4,
          "visits": [
            85,
            16,
            62,
            0,
            0,
            1,
            36
          ],
          "root_evaluations": 1,
          "leaf_evaluations": 174,
          "terminal_simulations": 26,
          "network_calls": 45
        },
        {
          "c_puct": 0.5,
          "batch_size": 8,
          "visits": [
            68,
            29,
            29,
            0,
            0,
            37,
            37
          ],
          "root_evaluations": 1,
          "leaf_evaluations": 186,
          "terminal_simulations": 14,
          "network_calls": 25
        },
        {
          "c_puct": 0.5,
          "batch_size": 16,
          "visits": [
            19,
            14,
            14,
            0,
            0,
            117,
            36
          ],
          "root_evaluations": 1,
          "leaf_evaluations": 127,
          "terminal_simulations": 73,
          "network_calls": 10
        },
        {
          "c_puct": 1,
          "batch_size": 1,
          "visits": [
            0,
            13,
            15,
            0,
            0,
            30,
            142
          ],
          "root_evaluations": 1,
          "leaf_evaluations": 140,
          "terminal_simulations": 60,
          "network_calls": 141
        },
        {
          "c_puct": 1,
          "batch_size": 4,
          "visits": [
            14,
            13,
            25,
            0,
            0,
            24,
            124
          ],
          "root_evaluations": 1,
          "leaf_evaluations": 132,
          "terminal_simulations": 68,
          "network_calls": 34
        },
        {
          "c_puct": 1,
          "batch_size": 8,
          "visits": [
            24,
            14,
            23,
            0,
            0,
            33,
            106
          ],
          "root_evaluations": 1,
          "leaf_evaluations": 151,
          "terminal_simulations": 49,
          "network_calls": 21
        },
        {
          "c_puct": 1,
          "batch_size": 16,
          "visits": [
            16,
            14,
            17,
            0,
            0,
            40,
            113
          ],
          "root_evaluations": 1,
          "leaf_evaluations": 127,
          "terminal_simulations": 73,
          "network_calls": 10
        },
        {
          "c_puct": 1.5,
          "batch_size": 1,
          "visits": [
            12,
            12,
            19,
            0,
            0,
            22,
            135
          ],
          "root_evaluations": 1,
          "leaf_evaluations": 126,
          "terminal_simulations": 74,
          "network_calls": 127
        },
        {
          "c_puct": 1.5,
          "batch_size": 4,
          "visits": [
            12,
            12,
            19,
            0,
            0,
            22,
            135
          ],
          "root_evaluations": 1,
          "leaf_evaluations": 118,
          "terminal_simulations": 82,
          "network_calls": 31
        },
        {
          "c_puct": 1.5,
          "batch_size": 8,
          "visits": [
            13,
            13,
            17,
            0,
            0,
            28,
            129
          ],
          "root_evaluations": 1,
          "leaf_evaluations": 115,
          "terminal_simulations": 85,
          "network_calls": 16
        },
        {
          "c_puct": 1.5,
          "batch_size": 16,
          "visits": [
            15,
            13,
            18,
            0,
            0,
            32,
            122
          ],
          "root_evaluations": 1,
          "leaf_evaluations": 132,
          "terminal_simulations": 68,
          "network_calls": 11
        },
        {
          "c_puct": 2,
          "batch_size": 1,
          "visits": [
            12,
            11,
            15,
            0,
            0,
            20,
            142
          ],
          "root_evaluations": 1,
          "leaf_evaluations": 100,
          "terminal_simulations": 100,
          "network_calls": 101
        },
        {
          "c_puct": 2,
          "batch_size": 4,
          "visits": [
            12,
            11,
            16,
            0,
            0,
            31,
            130
          ],
          "root_evaluations": 1,
          "leaf_evaluations": 107,
          "terminal_simulations": 93,
          "network_calls": 28
        },
        {
          "c_puct": 2,
          "batch_size": 8,
          "visits": [
            13,
            12,
            16,
            0,
            0,
            40,
            119
          ],
          "root_evaluations": 1,
          "leaf_evaluations": 113,
          "terminal_simulations": 87,
          "network_calls": 16
        },
        {
          "c_puct": 2,
          "batch_size": 16,
          "visits": [
            10,
            13,
            11,
            0,
            0,
            28,
            138
          ],
          "root_evaluations": 1,
          "leaf_evaluations": 106,
          "terminal_simulations": 94,
          "network_calls": 9
        }
      ]
    }
  ],
  "selection": {
    "method": "primeras dos posiciones sin victoria inmediata con visitas distintas entre lotes 1 y 16",
    "shuffle_seed": 120405,
    "examined_nonwinning": 2,
    "depths": [
      16,
      26
    ],
    "exploratory": true
  }
};
