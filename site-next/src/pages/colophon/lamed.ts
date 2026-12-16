import { gsap as rt } from 'gsap';
import { MorphSVGPlugin } from 'gsap/MorphSVGPlugin';
const In = { yod: "M227.38,260.21L227.38,260.21L220.19,245.81Q241.78,231.41 253.69,216.19Q265.59,200.96 265.59,184.90L265.59,184.90Q265.59,172.17 259.78,166.35Q253.96,160.54 238.46,160.54L238.46,160.54L195.27,160.54Q174.23,160.54 164.82,151.13Q155.40,141.71 155.40,117.35L155.40,117.35Q155.40,99.08 159.00,83.57Q162.60,68.07 166.75,57.00Q170.91,45.92 172.57,42.60L172.57,42.60L183.09,42.60L183.09,52.57Q183.09,59.21 186.69,63.92Q190.29,68.62 198.59,68.62L198.59,68.62L250.64,68.62Q270.02,68.62 278.60,77.21Q287.18,85.79 289.40,90.77L289.40,90.77Q291.61,95.20 293.00,104.89Q294.38,114.58 295.49,125.93Q296.60,137.28 296.60,146.70L296.60,146.70Q296.60,175.49 288.57,195.70Q280.54,215.91 268.91,228.64Q257.28,241.38 245.66,248.85Q234.03,256.33 227.38,260.21", seed: "M222,86C226.97,86 231,90.03 231,95C231,99.97 226.97,104 222,104C217.03,104 213,99.97 213,95C213,90.03 217.03,86 222,86Z", dot: "M226,42.6C248.09,42.6 266,60.51 266,82.6C266,104.69 248.09,122.6 226,122.6C203.91,122.6 186,104.69 186,82.6C186,60.51 203.91,42.6 226,42.6Z", logoLc: "M143.44,155.57l0,-35.93633c6.47458,-0.8826 12.26691,-3.90956 16.63793,-8.34183l24.80207,25.31816l26.31082,-57.25651c4.54135,1.96033 9.54842,3.04651 14.80918,3.04651c0.28408,0 0.56743,-0.00317 0.85,-0.00947v236.43947c-0.51,3.19 -0.78,6.46 -0.78,9.8c0,-0.53 -0.01,-1.06 -0.02,-1.58c-0.01,0.52 -0.02,1.05 -0.02,1.58c0,-25.99 -16.16,-48.1 -39,-57.01c-6.86,-2.71 -14.33,-4.23 -22.19,-4.23c-33.81,0 -61.24,27.42 -61.24,61.24c0,7.86 1.55,15.33 4.23,22.23c0.19,0.55 0.35,1.11 0.59,1.67c6.18,14.61 117.61,125.27 117.61,125.27c0,0 0,0 0.02,-0.02c0.02,0.02 0.02,0.02 0.02,0.02c0,0 0.26,-0.26 0.78,-0.77v36.28c-0.39,0.27 -0.66,0.38 -0.79,0.3c0,0 0,0 -0.01,0c0,0 0,0 -0.01,0c-1.71,1.07 -27.44,-30.43 -54.71,-58.62l-22.59,-23.63c-15.01,-15.92 -29.34,-31.57 -39.64,-43.87c-12.85,-15.37 -65.95,-158.45 -65.95,-158.45h0.04l-11.97,-31.91h43.03l-18.15264,-58.95626c9.47586,-2.94454 17.33488,-9.56063 21.91337,-18.18458z", logoRc: "M267.22,136.61l24.7313,-25.24592c4.39309,4.43266 10.21038,7.45149 16.7087,8.31331v35.89261l65.29898,-35.50999c4.60386,8.64463 12.50104,15.26914 22.01734,18.19934l-18.12632,58.89065h43.03l-11.97,31.91h0.04c0,0 -53.1,143.08 -65.95,158.45c-10.3,12.3 -24.63,27.95 -39.64,43.87l-22.59,23.63c-27.27,28.19 -53,59.69 -54.71,58.62c0,0 0,0 -0.01,0c0,0 0,0 -0.01,0c-0.12,0.08 -0.39,-0.02 -0.79,-0.3v-36.28c0.51,0.5 0.78,0.77 0.78,0.77c0,0 0,0 0.02,-0.02c0.02,0.02 0.02,0.02 0.02,0.02c0,0 111.43,-110.66 117.61,-125.27c0.24,-0.56 0.4,-1.12 0.59,-1.67c2.68,-6.9 4.23,-14.37 4.23,-22.23c0,-33.82 -27.43,-61.24 -61.24,-61.24c-7.86,0 -15.33,1.52 -22.19,4.23c-22.84,8.91 -39,31.02 -39,57.01c0,-0.53 -0.01,-1.06 -0.02,-1.58c-0.01,0.52 -0.02,1.05 -0.02,1.58c0,-3.33 -0.26,-6.61 -0.78,-9.8l0,-236.45737c0.24941,0.00491 0.49942,0.00737 0.75,0.00737c5.29298,0 10.32916,-1.09953 14.89258,-3.08263z", shieldL: "M226.85,318.83c-0.51,3.19 -0.78,6.46 -0.78,9.8c0,-0.53 -0.01,-1.06 -0.02,-1.58c-0.01,0.52 -0.02,1.05 -0.02,1.58c0,-25.99 -16.16,-48.1 -39,-57.01c-6.86,-2.71 -14.33,-4.23 -22.19,-4.23c-33.81,0 -61.24,27.42 -61.24,61.24c0,7.86 1.55,15.33 4.23,22.23c0.19,0.55 0.35,1.11 0.59,1.67c6.18,14.61 117.61,125.27 117.61,125.27c0,0 0,0 0.02,-0.02c0.02,0.02 0.02,0.02 0.02,0.02c0,0 0.26,-0.26 0.78,-0.77v36.28c-0.39,0.27 -0.66,0.38 -0.79,0.3c0,0 0,0 -0.01,0c0,0 0,0 -0.01,0c-1.71,1.07 -27.44,-30.43 -54.71,-58.62l-22.59,-23.63c-15.01,-15.92 -29.34,-31.57 -39.64,-43.87c-12.85,-15.37 -65.95,-158.45 -65.95,-158.45h0.04l-11.92499,-31.79l195.58499,0z", shieldR: "M408.91,229.06h0.04c0,0 -53.1,143.08 -65.95,158.45c-10.3,12.3 -24.63,27.95 -39.64,43.87l-22.59,23.63c-27.27,28.19 -53,59.69 -54.71,58.62c0,0 0,0 -0.01,0c0,0 0,0 -0.01,0c-0.12,0.08 -0.39,-0.02 -0.79,-0.3v-36.28c0.51,0.5 0.78,0.77 0.78,0.77c0,0 0,0 0.02,-0.02c0.02,0.02 0.02,0.02 0.02,0.02c0,0 111.43,-110.66 117.61,-125.27c0.24,-0.56 0.4,-1.12 0.59,-1.67c2.68,-6.9 4.23,-14.37 4.23,-22.23c0,-33.82 -27.43,-61.24 -61.24,-61.24c-7.86,0 -15.33,1.52 -22.19,4.23c-22.84,8.91 -39,31.02 -39,57.01c0,-0.53 -0.01,-1.06 -0.02,-1.58c-0.01,0.52 -0.02,1.05 -0.02,1.58c0,-3.33 -0.26,-6.61 -0.78,-9.8v-121.6l195.59249,0z", crown: "M143.44,155.57v-35.93633c6.47458,-0.8826 12.26691,-3.90956 16.63793,-8.34183l24.80207,25.31816l26.31082,-57.25651c4.54135,1.96033 9.54842,3.04651 14.80918,3.04651c0.28408,0 0.56743,-0.00317 0.85,-0.00947l0,0c4.98222,-0.1111 9.72409,-1.1965 14.04258,-3.07316l26.32742,57.29263l24.7313,-25.24592c4.39309,4.43266 10.21038,7.45149 16.7087,8.31331v35.89261l65.29898,-35.50999c4.60386,8.64463 12.50104,15.26914 22.01734,18.19934l-18.12632,58.89065h43.03l-0.60019,1.6h-388.45212l-0.60769,-1.62h43.03l-18.15264,-58.95626c9.47586,-2.94454 17.33488,-9.56063 21.91337,-18.18458z", crownBase: 197.25, logoOuter: "M56.01,137.89c-3.43,1.07 -7.06,1.63 -10.85,1.63c-20.52,0 -37.16,-16.64 -37.16,-37.16c0,-20.52 16.64,-37.16 37.04,-37.2c20.52,0 37.16,16.64 37.16,37.16c0,6.34 -1.59,12.33 -4.39,17.56l65.63,35.69v-36.2c-1.15,0.16 -2.67,0.23 -3.87,0.23c-15.77,0 -28.58,-12.81 -28.58,-28.58c0,-15.76 12.81,-28.58 28.58,-28.58c15.76,0 28.58,12.81 28.58,28.58c0,7.82 -3.15,14.93 -8.26,20.08l24.99,25.51l26.34,-57.32c-13.17,-5.7 -22.43,-18.84 -22.43,-34.13c0,-20.52 16.64,-37.16 37.16,-37.16c0.03,0 0.06,0 0.09,0c0,0 0,0 0.01,0c0,0 0,0 0.01,0c0.03,0 0.06,0 0.09,0c20.52,0 37.16,16.64 37.16,37.16c0,15.29 -9.26,28.43 -22.43,34.13l26.34,57.32l24.99,-25.51c-5.11,-5.15 -8.26,-12.26 -8.26,-20.08c0,-15.77 12.82,-28.58 28.58,-28.58c15.77,0 28.58,12.82 28.58,28.58c0,15.77 -12.81,28.58 -28.58,28.58c-1.2,0 -2.72,-0.07 -3.87,-0.23v36.2l65.63,-35.69c-2.8,-5.23 -4.39,-11.22 -4.39,-17.56c0,-20.52 16.64,-37.16 37.16,-37.16c20.4,0.04 37.04,16.68 37.04,37.2c0,20.52 -16.64,37.16 -37.16,37.16c-3.79,0 -7.42,-0.56 -10.85,-1.63l-18.24,59.26h43.03l-11.97,31.91h0.04c0,0 -53.1,143.08 -65.95,158.45c-10.3,12.3 -24.63,27.95 -39.64,43.87l-22.59,23.63c-27.27,28.19 -53,59.69 -54.71,58.62c0,0 0,0 -0.01,0c0,0 0,0 -0.01,0c-1.71,1.07 -27.44,-30.43 -54.71,-58.62l-22.59,-23.63c-15.01,-15.92 -29.34,-31.57 -39.64,-43.87c-12.85,-15.37 -65.95,-158.45 -65.95,-158.45h0.04l-11.97,-31.91h43.03z", heartRound: "M226.03,328.65c0,-25.99 -16.16,-48.1 -39,-57.01c-6.86,-2.71 -14.33,-4.23 -22.19,-4.23c-33.81,0 -61.24,27.42 -61.24,61.24c0,7.86 1.55,15.33 4.23,22.23c0.19,0.55 0.35,1.11 0.59,1.67c6.18,14.61 117.61,125.27 117.61,125.27c0,0 0,0 0.02,-0.02c0.02,0.02 0.02,0.02 0.02,0.02c0,0 111.43,-110.66 117.61,-125.27c0.24,-0.56 0.4,-1.12 0.59,-1.67c2.68,-6.9 4.23,-14.37 4.23,-22.23c0,-33.82 -27.43,-61.24 -61.24,-61.24c-7.86,0 -15.33,1.52 -22.19,4.23c-22.84,8.91 -39,31.02 -39,57.01c0,-0.53 -0.01,-1.06 -0.02,-1.58c-0.01,0.52 -0.02,1.05 -0.02,1.58z", heartPixel: "M141.26692,267.4h56.53538l0,19.12818h18.83846v19.12818l18.81846,0v-19.12818h18.83846v-19.12818h56.53538v19.12818h18.83846v19.12818h18.83846v57.40455h-18.83846v19.12818h-18.83846v19.12818h-18.83846v19.12818h-18.83846v19.12818h-18.83846v19.12818l-18.83846,0v19.12818h-18.85846v-19.12818h-18.83846l0,-19.12818h-18.83846l0,-19.12818h-18.83846v-19.12818h-18.83846l0,-19.12818h-18.83846l0,-19.12818h-18.83846v-57.40455l18.83846,0v-19.12818h18.83846z", w: 452.1, h: 521.66, letterL: "M112.29,491.14c-9.60,0 -16.52,-2.95 -20.76,-8.86c-4.24,-5.90 -6.36,-12.92 -6.36,-21.04c0,-6.27 0.73,-12.27 2.21,-18.00c1.47,-5.72 2.21,-11.16 2.21,-16.33c0,-3.32 -1.01,-7.20 -3.04,-11.63c-2.03,-4.43 -6.36,-9.04 -13.01,-13.84l-56.49,-43.20c-10.33,-8.12 -18.09,-17.90 -23.26,-29.35c-5.16,-11.44 -8.67,-23.16 -10.52,-35.17c-1.84,-12.00 -2.76,-22.61 -2.76,-31.84c0,-17.35 1.47,-31.93 4.43,-43.75c2.95,-11.81 5.35,-19.75 7.20,-23.81c1.47,-3.69 3.87,-6.83 7.20,-9.41c3.32,-2.58 8.30,-3.87 14.95,-3.87h134.58c9.23,0 16.70,-1.10 22.43,-3.32c5.72,-2.21 8.58,-7.01 8.58,-14.40c0,-7.01 -1.93,-14.67 -5.81,-22.98c-3.87,-8.30 -7.75,-17.16 -11.63,-26.58c-3.87,-9.41 -5.81,-19.10 -5.81,-29.07c0,-2.58 0.73,-6.46 2.21,-11.63c1.47,-5.16 5.90,-8.49 13.29,-9.96l27.13,-6.09c4.80,-1.10 7.20,-3.69 7.20,-7.75v-6.64h10.52c1.47,3.69 3.69,9.60 6.64,17.72c2.95,8.12 4.43,16.98 4.43,26.58c0,8.12 -1.47,14.12 -4.43,18.00c-2.95,3.87 -6.64,6.18 -11.07,6.92l-13.84,2.76c-2.21,0.36 -3.87,1.01 -4.98,1.93c-1.10,0.92 -1.66,2.86 -1.66,5.81c0,3.69 0.73,8.95 2.21,15.78c1.47,6.83 3.32,14.86 5.53,24.09c2.21,9.23 4.06,19.20 5.53,29.90c1.47,10.70 2.21,21.60 2.21,32.67c0,14.03 -1.93,25.56 -5.81,34.61c-3.87,9.04 -10.98,13.56 -21.32,13.56h-129.60c-12.55,0 -20.67,2.49 -24.36,7.47c-3.69,4.98 -5.53,11.90 -5.53,20.76c0,7.75 1.38,14.86 4.15,21.32c2.76,6.46 7.29,12.27 13.56,17.44l54.27,40.98c12.92,9.96 24.36,21.32 34.33,34.06c9.96,12.73 14.95,26.86 14.95,42.37c0,10.70 -2.76,19.01 -8.30,24.92c-5.53,5.90 -12.73,8.86 -21.60,8.86z", letterR: "M339.80,491.14c-8.86,0 -16.06,-2.95 -21.60,-8.86c-5.53,-5.90 -8.30,-14.21 -8.30,-24.92c0,-15.50 4.98,-29.63 14.95,-42.37c9.96,-12.73 21.41,-24.09 34.33,-34.06l54.27,-40.98c6.27,-5.16 10.80,-10.98 13.56,-17.44c2.76,-6.46 4.15,-13.56 4.15,-21.32c0,-8.86 -1.84,-15.78 -5.53,-20.76c-3.69,-4.98 -11.81,-7.47 -24.36,-7.47h-129.60c-10.33,0 -17.44,-4.52 -21.32,-13.56c-3.87,-9.04 -5.81,-20.58 -5.81,-34.61c0,-11.07 0.73,-21.96 2.21,-32.67c1.47,-10.70 3.32,-20.67 5.53,-29.90c2.21,-9.23 4.06,-17.26 5.53,-24.09c1.47,-6.83 2.21,-12.09 2.21,-15.78c0,-2.95 -0.55,-4.89 -1.66,-5.81c-1.10,-0.92 -2.76,-1.56 -4.98,-1.93l-13.84,-2.76c-4.43,-0.73 -8.12,-3.04 -11.07,-6.92c-2.95,-3.87 -4.43,-9.87 -4.43,-18.00c0,-9.60 1.47,-18.46 4.43,-26.58c2.95,-8.12 5.16,-14.03 6.64,-17.72h10.52v6.64c0,4.06 2.40,6.64 7.20,7.75l27.13,6.09c7.38,1.47 11.81,4.80 13.29,9.96c1.47,5.16 2.21,9.04 2.21,11.63c0,9.96 -1.93,19.66 -5.81,29.07c-3.87,9.41 -7.75,18.27 -11.63,26.58c-3.87,8.30 -5.81,15.96 -5.81,22.98c0,7.38 2.86,12.18 8.58,14.40c5.72,2.21 13.20,3.32 22.43,3.32h134.58c6.64,0 11.63,1.29 14.95,3.87c3.32,2.58 5.72,5.72 7.20,9.41c1.84,4.06 4.24,12.00 7.20,23.81c2.95,11.81 4.43,26.40 4.43,43.75c0,9.23 -0.92,19.84 -2.76,31.84c-1.84,12.00 -5.35,23.72 -10.52,35.17c-5.16,11.44 -12.92,21.23 -23.26,29.35l-56.49,43.20c-6.64,4.80 -10.98,9.41 -13.01,13.84c-2.03,4.43 -3.04,8.30 -3.04,11.63c0,5.16 0.73,10.61 2.21,16.33c1.47,5.72 2.21,11.72 2.21,18.00c0,8.12 -2.12,15.13 -6.36,21.04c-4.24,5.90 -11.16,8.86 -20.76,8.86z", logoL: "M56.01,137.89c-3.43,1.07 -7.06,1.63 -10.85,1.63c-20.52,0 -37.16,-16.64 -37.16,-37.16c0,-20.52 16.64,-37.16 37.04,-37.2c20.52,0 37.16,16.64 37.16,37.16c0,6.34 -1.59,12.33 -4.39,17.56l65.63,35.69v-36.2c-1.15,0.16 -2.67,0.23 -3.87,0.23c-15.77,0 -28.58,-12.81 -28.58,-28.58c0,-15.76 12.81,-28.58 28.58,-28.58c15.76,0 28.58,12.81 28.58,28.58c0,7.82 -3.15,14.93 -8.26,20.08l24.99,25.51l26.34,-57.32c-13.17,-5.7 -22.43,-18.84 -22.43,-34.13c0,-20.52 16.64,-37.16 37.16,-37.16c0.03,0 0.06,0 0.09,0c0,0 0,0 0.01,0c0,0 0,0 0.01,0c0.03,0 0.06,0 0.09,0c0.23,0 0.46,0.00 0.7,0.00v310.83c-0.51,3.19 -0.78,6.46 -0.78,9.80c0,-0.53 -0.01,-1.06 -0.02,-1.58c-0.01,0.52 -0.02,1.05 -0.02,1.58c0,-25.99 -16.16,-48.1 -39,-57.01c-6.86,-2.71 -14.33,-4.23 -22.19,-4.23c-33.81,0 -61.24,27.42 -61.24,61.24c0,7.86 1.55,15.33 4.23,22.23c0.19,0.55 0.35,1.11 0.59,1.67c6.18,14.61 117.61,125.27 117.61,125.27c0,0 0,0 0.02,-0.02c0.02,0.02 0.02,0.02 0.02,0.02c0,0 0.26,-0.26 0.78,-0.77l0,36.28c-0.39,0.27 -0.66,0.38 -0.79,0.30c0,0 0,0 -0.01,0c0,0 0,0 -0.01,0c-1.71,1.07 -27.44,-30.43 -54.71,-58.62l-22.59,-23.63c-15.01,-15.92 -29.34,-31.57 -39.64,-43.87c-12.85,-15.37 -65.95,-158.45 -65.95,-158.45h0.04l-11.97,-31.91h43.03z", logoR: "M225.95,8c0.03,0 0.06,0 0.09,0c0,0 0,0 0.01,0c0,0 0,0 0.01,0c0.03,0 0.06,0 0.09,0c20.52,0 37.16,16.64 37.16,37.16c0,15.29 -9.26,28.43 -22.43,34.13l26.34,57.32l24.99,-25.51c-5.11,-5.15 -8.26,-12.26 -8.26,-20.08c0,-15.77 12.82,-28.58 28.58,-28.58c15.77,0 28.58,12.82 28.58,28.58c0,15.77 -12.81,28.58 -28.58,28.58c-1.2,0 -2.72,-0.07 -3.87,-0.23v36.2l65.63,-35.69c-2.8,-5.23 -4.39,-11.22 -4.39,-17.56c0,-20.52 16.64,-37.16 37.16,-37.16c20.4,0.04 37.04,16.68 37.04,37.2c0,20.52 -16.64,37.16 -37.16,37.16c-3.79,0 -7.42,-0.56 -10.85,-1.63l-18.24,59.26h43.03l-11.97,31.91h0.04c0,0 -53.1,143.08 -65.95,158.45c-10.3,12.3 -24.63,27.95 -39.64,43.87l-22.59,23.63c-27.27,28.19 -53,59.69 -54.71,58.62c0,0 0,0 -0.01,0c0,0 0,0 -0.01,0c-0.12,0.08 -0.39,-0.02 -0.79,-0.30l0,-36.28c0.51,0.50 0.78,0.77 0.78,0.77c0,0 0,0 0.02,-0.02c0.02,0.02 0.02,0.02 0.02,0.02c0,0 111.43,-110.66 117.61,-125.27c0.24,-0.56 0.4,-1.12 0.59,-1.67c2.68,-6.9 4.23,-14.37 4.23,-22.23c0,-33.82 -27.43,-61.24 -61.24,-61.24c-7.86,0 -15.33,1.52 -22.19,4.23c-22.84,8.91 -39,31.02 -39,57.01c0,-0.53 -0.01,-1.06 -0.02,-1.58c-0.01,0.52 -0.02,1.05 -0.02,1.58c0,-3.33 -0.26,-6.61 -0.78,-9.80l0,-310.83c0.23,-0.00 0.46,-0.00 0.7,-0.00z", logoD: "M56.01,137.89c-3.43,1.07 -7.06,1.63 -10.85,1.63c-20.52,0 -37.16,-16.64 -37.16,-37.16c0,-20.52 16.64,-37.16 37.04,-37.2c20.52,0 37.16,16.64 37.16,37.16c0,6.34 -1.59,12.33 -4.39,17.56l65.63,35.69v-36.2c-1.15,0.16 -2.67,0.23 -3.87,0.23c-15.77,0 -28.58,-12.81 -28.58,-28.58c0,-15.76 12.81,-28.58 28.58,-28.58c15.76,0 28.58,12.81 28.58,28.58c0,7.82 -3.15,14.93 -8.26,20.08l24.99,25.51l26.34,-57.32c-13.17,-5.7 -22.43,-18.84 -22.43,-34.13c0,-20.52 16.64,-37.16 37.16,-37.16c0.03,0 0.06,0 0.09,0c0.00,0 0.00,0 0.01,0c0.00,0 0.00,0 0.01,0c0.03,0 0.06,0 0.09,0c20.52,0 37.16,16.64 37.16,37.16c0,15.29 -9.26,28.43 -22.43,34.13l26.34,57.32l24.99,-25.51c-5.11,-5.15 -8.26,-12.26 -8.26,-20.08c0,-15.77 12.82,-28.58 28.58,-28.58c15.77,0 28.58,12.82 28.58,28.58c0,15.77 -12.81,28.58 -28.58,28.58c-1.2,0 -2.72,-0.07 -3.87,-0.23v36.2l65.63,-35.69c-2.8,-5.23 -4.39,-11.22 -4.39,-17.56c0,-20.52 16.64,-37.16 37.16,-37.16c20.4,0.04 37.04,16.68 37.04,37.2c0,20.52 -16.64,37.16 -37.16,37.16c-3.79,0 -7.42,-0.56 -10.85,-1.63l-18.24,59.26l43.03,0l-11.97,31.91h0.04c0,0 -53.1,143.08 -65.95,158.45c-10.3,12.3 -24.63,27.95 -39.64,43.87l-22.59,23.63c-27.27,28.19 -53,59.69 -54.71,58.62c-0.00,0.00 -0.00,0.00 -0.01,0.00c-0.00,-0.00 -0.00,-0.00 -0.01,-0.00c-1.71,1.07 -27.44,-30.43 -54.71,-58.62l-22.59,-23.63c-15.01,-15.92 -29.34,-31.57 -39.64,-43.87c-12.85,-15.37 -65.95,-158.45 -65.95,-158.45h0.04l-11.97,-31.91l43.03,0zM226.03,328.65c0,-25.99 -16.16,-48.1 -39,-57.01c-6.86,-2.71 -14.33,-4.23 -22.19,-4.23c-33.81,0 -61.24,27.42 -61.24,61.24c0,7.86 1.55,15.33 4.23,22.23c0.19,0.55 0.35,1.11 0.59,1.67c6.18,14.61 117.61,125.27 117.61,125.27c0,0 0,0 0.02,-0.02c0.02,0.02 0.02,0.02 0.02,0.02c0,0 111.43,-110.66 117.61,-125.27c0.24,-0.56 0.4,-1.12 0.59,-1.67c2.68,-6.9 4.23,-14.37 4.23,-22.23c0,-33.82 -27.43,-61.24 -61.24,-61.24c-7.86,0 -15.33,1.52 -22.19,4.23c-22.84,8.91 -39,31.02 -39,57.01c0,-0.53 -0.01,-1.06 -0.02,-1.58c-0.01,0.52 -0.02,1.05 -0.02,1.58z" };
const K9 = (n: any, e: any) => {
    if (!e)
        return n;
    let t = 0;
    return n.replace(/-?\d*\.?\d+(?:e-?\d+)?/g, (a: any) => t++ % 2 === 0 ? (+a + e).toFixed(2) : a);
};
const hie = { top: 42.6, bottom: 491.1, depth: 80, round: 14, half: 123.75, axL: 104.25, axR: 347.75, mid: 226, seed: [222, 95], crown: [[45, 102.5, 36.95], [139.5, 91, 28.5], [226, 45, 37], [312.5, 91, 28.53], [407, 102.5, 37.01]] };
const pie = "Alpha Digital Company";
const J9 = [...pie].map((n: any) => n.charCodeAt(0).toString(2).padStart(8, "0"));
const AM = J9.join(" ") + " ";
const ca = { size: 68, track: -1, stretch: 1.2, baseline: 246, left: 80, right: 372 };
const mie = .6 * ca.size + ca.track;
const gie = 255;
const ra = { cols: 8, rows: 1, cell: 36.5, x: 80, y: 178.125, h: 78.75 };
const vx = J9.join("");
function createTimeline(n: any, effects: (() => void)[]) {
    const reference = (current: any): any => ({ current });
    const callback = (fn: any, _dependencies: any): any => fn;
    const memo = (fn: any, _dependencies: any): any => fn();
    const effect = (fn: any, _dependencies: any): void => {
        const dispose = fn();
        if (dispose)
            effects.push(dispose);
    };
    let e = reference(null), t = reference(1), a = reference("round"), i = reference("feed"), r = reference(!1), o = reference(null), s = callback(() => {
        o.current && cancelAnimationFrame(o.current), o.current = null;
    }, []), c = callback(() => {
        s(), r.current = !0;
        let v = n.bits.current;
        if (!v)
            return;
        let x = v.querySelector("[data-feed]"), b = v.querySelector("[data-field]"), g = matchMedia("(prefers-reduced-motion: reduce)").matches, S = i.current === "field";
        x && (x.style.display = S ? "none" : ""), b && (b.style.display = S ? "" : "none");
        let _ = performance.now();
        if (!S && x) {
            x.textContent = AM + AM + AM;
            let N = AM.length * mie, B = Number(x.dataset.x0 ?? x.getAttribute("x"));
            if (x.dataset.x0 = String(B), x.setAttribute("x", String(B)), g)
                return;
            let H = 0, X = (K: any) => {
                H = (H + (K - _) / 1e3 * gie * t.current) % N, _ = K, x.setAttribute("x", (B - H).toFixed(2)), o.current = requestAnimationFrame(X);
            };
            o.current = requestAnimationFrame(X);
            return;
        }
        if (!b)
            return;
        let M = Array.from(b.children), { cols: L } = ra, I = 0, R = 0, P = 0, T = () => {
            M.forEach((N: any, B: any) => {
                let H = B % L, X = Math.floor(B / L), K = Math.round(2.2 * Math.sin(H * .55 + X * .9 - P * 2.4)), Z = vx[((I + H + X * L + K) % vx.length + vx.length) % vx.length];
                if (N.dataset.v === Z)
                    return;
                N.dataset.v = Z, N.firstElementChild.setAttribute("fill-opacity", Z === "1" ? "1" : "0");
                let Q = N.lastElementChild;
                Q.textContent = Z, Q.setAttribute("fill", Z === "1" ? "#fff" : "#000");
            });
        };
        if (T(), g)
            return;
        let E = (N: any) => {
            let B = (N - _) / 1e3 * t.current;
            _ = N, P += B, R += B, R > .11 && (R = 0, I = (I + 1) % vx.length), T(), o.current = requestAnimationFrame(E);
        };
        o.current = requestAnimationFrame(E);
    }, [n, s]), f = callback((v: any) => {
        t.current = v, e.current?.timeScale(v);
    }, []), d = callback(() => {
        let { a: v, b: x, shape: b, group: g, caption: S, p1: _, p2: M, la: L, lb: I, ca: R, cb: P, yod: T } = n;
        if (!v.current || !x.current || !b.current || !g.current || !_.current || !M.current || !L.current || !I.current || !R.current || !P.current || !T.current)
            return null;
        let E = R.current, N = P.current, B = T.current, H = n.ring.current, X = v.current, K = x.current, Z = b.current, Q = g.current, ie = _.current, pe = M.current, V = L.current, me = I.current, Ie = hie, ye = { show: 0, sx: 1, rx: Ie.depth / 2, h: Ie.depth, x1: Ie.mid, x2: Ie.mid, turn: 0, morphing: 0 }, qe = { x: 0 }, ot = n.dots.current ? Array.from(n.dots.current.children) : [], re = { spread: 0, ang: -Math.PI / 2, size: 0, land: 0, on: 1 }, de = { g: 0 }, Le = n.crown.current, We = In.crownBase, Te = 24, pt = () => {
            if (ye.morphing === 1) {
                let ee = Z.getBBox();
                return [ee.x, ee.y, ee.width, ee.height];
            }
            if (ye.show) {
                let ee = (1 - ye.turn) * Math.PI / 2, ae = ye.turn === 0 ? Ie.depth * ye.sx / 2 : (Ie.half * 2 * Math.cos(ee) + Ie.depth * Math.sin(ee)) / 2, oe = Math.min(ye.x1, ye.x2) - ae, Fe = Math.max(ye.x1, ye.x2) + ae;
                return [oe, Ie.top, Fe - oe, ye.h];
            }
            let q = B.getBBox();
            return [q.x, q.y, q.width, q.height];
        }, bt = () => {
            let [q, ee, ae, oe] = pt(), Fe = q + ae / 2, Re = ee + oe / 2, Ye = ae / 2 * Math.SQRT2 + Te + re.size, Qe = oe / 2 * Math.SQRT2 + Te + re.size;
            ot.forEach((_e: any, Ee: any) => {
                let [Ge, Ke, Pe] = Ie.crown[Ee], mt = We + (Ke - We) * de.g, G = re.ang + Ee * 2 * Math.PI / 5, Ve = Ie.seed[0] + (Fe + Ye * Math.cos(G) - Ie.seed[0]) * re.spread, Ce = Ie.seed[1] + (Re + Qe * Math.sin(G) - Ie.seed[1]) * re.spread;
                _e.setAttribute("cx", (Ve + (Ge - Ve) * re.land).toFixed(2)), _e.setAttribute("cy", (Ce + (mt - Ce) * re.land).toFixed(2)), _e.setAttribute("r", (re.size + (Pe - re.size) * (.45 * re.land + .55 * de.g)).toFixed(2)), _e.style.opacity = String(re.on);
            });
        }, ze = (q: any, ee: any, ae: any, oe: any) => {
            q.setAttribute("x", ee.toFixed(2)), q.setAttribute("width", Math.max(ae, 0).toFixed(2)), q.setAttribute("y", String(Ie.top)), q.setAttribute("height", ye.h.toFixed(2)), q.setAttribute("rx", Math.min(ye.rx, ae / 2, ye.h / 2).toFixed(2)), q.style.opacity = oe ? String(ye.show * Math.min(1, ae / 8)) : "0";
        }, Ae = Ie.half * 2, xe = (q: any, ee: any, ae: any, oe: any, Fe: any, Re: any, Ye: any) => {
            let Qe = q.children, _e = Qe.length, Ee = Ae * Fe, Ge = Math.min(Math.max(Ee, 18, 2 * Ye / (_e - 1)), Ee + Ye), Ke = Math.max(Ye - (Ge - Ee), 0);
            for (let mt = 0; mt < _e; mt++) {
                let G = -Ke / 2 + Ke * mt / (_e - 1);
                Qe[mt].setAttribute("transform", `translate(${(ae + G).toFixed(2)} 0) scale(${(Ge / Ae).toFixed(5)} 1) translate(${-oe} 0)`);
            }
            let Pe = Ee + Ye + 1;
            ee.setAttribute("x", (ae - Pe / 2).toFixed(2)), ee.setAttribute("width", Pe.toFixed(2)), ee.setAttribute("y", String(Ie.top - 1)), ee.setAttribute("height", String(Ie.bottom - Ie.top + 2)), ee.setAttribute("rx", Math.min(Ie.round * Re, Pe / 2).toFixed(2));
        }, he = n.heart.current, j = n.bits.current, U = a.current === "pixel", it = () => In.logoOuter + (U && he ? he.getAttribute("d") ?? In.heartRound : In.heartRound), ke = () => {
            if (ye.morphing === 2) {
                Z.setAttribute("d", it());
                return;
            }
            if (ye.morphing) {
                Z.setAttribute("fill-rule", "nonzero"), Z.setAttribute("d", K9(X.getAttribute("d") ?? "", qe.x) + K9(K.getAttribute("d") ?? "", -qe.x)), Le && (Le.setAttribute("transform", `translate(0 ${We}) scale(1 ${de.g.toFixed(4)}) translate(0 ${-We})`), Le.style.opacity = de.g > .001 ? "1" : "0"), bt();
                return;
            }
            let q = (1 - ye.turn) * Math.PI / 2, ee = Math.cos(q), ae = Math.sin(q), oe = Ie.depth * ae;
            if (ye.turn === 0) {
                let Fe = Ie.depth * ye.sx;
                ze(ie, ye.x1 - Fe / 2, Fe, !0), ze(pe, ye.x2 - Fe / 2, Fe, ye.x2 !== ye.x1), V.style.opacity = me.style.opacity = "0";
            }
            else
                ie.style.opacity = pe.style.opacity = "0", xe(V, E, ye.x1, Ie.axL, ee, ae, oe), xe(me, N, ye.x2, Ie.axR, ee, ae, oe), V.style.opacity = me.style.opacity = "1";
            Z.style.opacity = "0", bt();
        }, He = () => {
            ye.morphing = 1, ie.style.opacity = pe.style.opacity = V.style.opacity = me.style.opacity = "0", Z.style.opacity = "1", ke();
        }, Me = (q: any) => () => {
            S.current && (S.current.textContent = q);
        };
        s(), r.current = !1, he && rt.set(he, { attr: { d: In.heartRound } }), j && rt.set(j, { opacity: 0 }), rt.set(B, { attr: { d: In.seed }, opacity: 0, scale: 0, svgOrigin: "222 95" }), H && rt.set(H, { attr: { r: 4, "stroke-width": 3 }, opacity: 0 }), rt.set(X, { attr: { d: In.letterL } }), rt.set(K, { attr: { d: In.letterR } }), rt.set(Q, { opacity: 1, y: 0, scale: 1, scaleX: 1, transformOrigin: "50% 50%" }), ke();
        let z = Ie.bottom - Ie.top, D = rt.timeline({ paused: !0, onUpdate: ke });
        return D.to(B, { opacity: 1, scale: 1, duration: .5, ease: "back.out(2.5)" }, .2), H && D.to(H, { keyframes: [{ opacity: .7, duration: .05 }, { attr: { r: 48, "stroke-width": .5 }, opacity: 0, duration: .8, ease: "expo.out" }] }, .25), D.to(re, { spread: 1, size: 8, duration: 1.1, ease: "expo.out" }, .55).to(re, { ang: -Math.PI / 2 + Math.PI * 3.2, duration: 7, ease: "sine.inOut" }, .55).call(Me("Yod  \u05D9"), [], .85).to(B, { morphSVG: { shape: In.yod, type: "linear", shapeIndex: "auto" }, duration: .9, ease: "expo.inOut" }, .8).to(B, { morphSVG: { shape: In.dot, type: "linear", shapeIndex: "auto" }, duration: .75, ease: "power3.inOut" }, 2.05).call(() => {
            ye.show = 1, B.style.opacity = "0", ke();
        }, [], 2.8).call(Me("Lamed  \u05DC  from the side"), [], 2.8).to(ye, { sx: 1.12, h: Ie.depth * .88, duration: .16, ease: "power2.out" }, 2.8).to(ye, { sx: 1, h: z + 8, rx: Ie.round, duration: .8, ease: "expo.inOut" }, 2.96).to(ye, { h: z, duration: .4, ease: "power2.out" }, 3.76).call(Me("Two Lameds"), [], 3.6).to(ye, { x1: Ie.axL, x2: Ie.axR, duration: .9, ease: "expo.inOut" }, 3.6).to(ye, { turn: 1, duration: 1.4, ease: "power3.inOut" }, 4.25).call(Me("Two Lameds  \u05DC \u05DC"), [], 5.1).call(He, [], 5.65).addLabel("morph", 5.65).to(X, { morphSVG: { shape: In.shieldL, type: "linear", shapeIndex: "auto" }, duration: 1.6, ease: "power3.inOut" }, "morph").to(K, { morphSVG: { shape: In.shieldR, type: "linear", shapeIndex: "auto" }, duration: 1.6, ease: "power3.inOut" }, "morph").to(qe, { x: 9, duration: 1, ease: "sine.inOut" }, "morph").to(qe, { x: 0, duration: .6, ease: "power2.out" }, "morph+=1.0").to(re, { land: 1, duration: 1.7, ease: "power3.inOut" }, "morph-=0.2").call(Me("One heart"), [], "morph+=1.3").to(de, { g: 1, duration: 1.15, ease: "back.out(1.5)" }, "morph+=1.25").call(() => {
            ye.morphing = 2, re.on = 0, bt(), Le && (Le.style.opacity = "0"), Z.setAttribute("fill-rule", "evenodd"), Z.setAttribute("d", it());
        }, [], "morph+=2.4").to(Q, { scale: 1.02, duration: .25, ease: "sine.out" }, "morph+=2.4").to(Q, { scale: 1, duration: .8, ease: "power3.out" }), U && he && D.to(he, { morphSVG: { shape: In.heartPixel, type: "linear", shapeIndex: "auto" }, duration: .7, ease: "power3.inOut" }, "morph+=2.55"), j && D.call(c, [], "morph+=2.7").to(j, { opacity: 1, duration: .6, ease: "power2.out" }, "morph+=2.7"), D;
    }, [n, c, s]), p = callback(() => {
        if (e.current?.kill(), matchMedia("(prefers-reduced-motion: reduce)").matches) {
            let v = n.shape.current, x = n.group.current;
            v && x && (rt.set(x, { opacity: 1, y: 0, scale: 1 }), v.style.opacity = "1", v.setAttribute("fill-rule", "evenodd"), v.setAttribute("d", In.logoOuter + (a.current === "pixel" ? In.heartPixel : In.heartRound))), n.bits.current && (rt.set(n.bits.current, { opacity: 1 }), c());
            for (let b of [n.p1.current, n.p2.current, n.la.current, n.lb.current, n.yod.current, n.ring.current, n.crown.current, ...n.dots.current ? Array.from(n.dots.current.children) : []])
                b && (b.style.opacity = "0");
            n.caption.current && (n.caption.current.textContent = "One heart");
            return;
        }
        e.current = d(), e.current?.timeScale(t.current).play(0);
    }, [n, d]);
    effect(() => {
        let v = n.stage.current;
        if (!v)
            return;
        let x = n.group.current;
        x && rt.set(x, { opacity: 0 });
        let b = new IntersectionObserver(([g]: any) => {
            g.isIntersecting && (b.disconnect(), p());
        }, { threshold: .4 });
        return b.observe(v), () => {
            b.disconnect(), e.current?.kill(), s();
        };
    }, [n, p, s]);
    let h = callback((v: any) => {
        a.current = v, p();
    }, [p]), m = callback((v: any) => {
        i.current = v, r.current && c();
    }, [c]);
    return memo(() => ({ play: p, setSpeed: f, setHeart: h, setDigits: m, suspend: () => {
            e.current?.pause();
            s();
        }, resume: () => {
            e.current?.resume();
            if (r.current)
                c();
        } }), [p, f, h, m]);
}

export function mountLamed(): () => void {
  const section = document.querySelector<HTMLElement>('section[aria-labelledby="lamed-title"]');
  const svg = section?.querySelector('svg');
  if (!section || !svg) return () => {};
  rt.registerPlugin(MorphSVGPlugin);
  const effects: (() => void)[] = [];
  const ref = (current: Element | null) => ({ current });
  const group = svg.children[4];
  const children = group.children;
  const refs = {
    a: ref(svg.children[0]), b: ref(svg.children[1]), heart: ref(svg.children[2]),
    shape: ref(children[8]), group: ref(group), caption: ref(svg.nextElementSibling),
    stage: ref(svg.parentElement), p1: ref(children[0]), p2: ref(children[1]),
    ring: ref(children[2]), yod: ref(children[3]), la: ref(children[4]), lb: ref(children[5]),
    crown: ref(children[6]), dots: ref(children[7]),
    ca: ref(svg.querySelector('#lamed-clip-l rect')), cb: ref(svg.querySelector('#lamed-clip-r rect')),
    bits: ref(svg.querySelector('#lamed-bits > g')),
  };
  const api = createTimeline(refs, effects);
  const listeners: (() => void)[] = [];
  const bind = (button: HTMLButtonElement, action: () => void) => {
    button.addEventListener('click', action);
    listeners.push(() => button.removeEventListener('click', action));
  };
  const replay = [...section.querySelectorAll<HTMLButtonElement>('button')].find(button => button.textContent?.trim().toLowerCase() === 'replay');
  if (replay) bind(replay, () => api.play());
  for (const [label, values, setter] of [
    ['Animation speed', [1, 1.5, 2], api.setSpeed],
    ['Heart style', ['round', 'pixel'], api.setHeart],
    ['Binary style', ['feed', 'field'], api.setDigits],
  ] as const) {
    const buttons = [...section.querySelectorAll<HTMLButtonElement>('[aria-label="'+label+'"] button')];
    buttons.forEach((button, index) => bind(button, () => {
      setter(values[index]);
      buttons.forEach(other => {
        const selected = other === button;
        other.setAttribute('aria-pressed', String(selected));
        other.classList.toggle('bg-white', selected);
        other.classList.toggle('text-black', selected);
        other.classList.toggle('text-white', !selected);
      });
    }));
  }
  const visibility = new IntersectionObserver(([entry]) => {if(entry.isIntersecting)api.resume();else api.suspend();});
  visibility.observe(svg);
  const hidden = () => document.hidden ? api.suspend() : api.resume();
  document.addEventListener('visibilitychange', hidden);
  return () => { visibility.disconnect(); document.removeEventListener('visibilitychange', hidden); listeners.forEach(dispose => dispose()); effects.forEach(dispose => dispose()); };
}
