import React, { useRef, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import { useControls } from 'leva';
import * as THREE from 'three';

const ParticleWave = () => {
    const meshRef = useRef();
    const linesRef = useRef();

    // Leva controls
    const {
        particleColor,
        particleSize,
        separation,
        waveFrequency,
        waveAmplitude,
        waveSpeed,
        wavePeaking,
        showLines,
        lineColor,
        lineOpacity,
        lineFadeOffset,
        lineFadeSharpness
    } = useControls({
        particleColor: { value: '#ffffff', label: 'Particle Color' },
        particleSize: { value: 0.12, min: 0.01, max: 0.5, step: 0.01, label: 'Particle Size' },
        separation: { value: 1.5, min: 0.5, max: 5, step: 0.1, label: 'Grid Separation' },

        waveFrequency: { value: 0.4, min: 0.1, max: 2, step: 0.1, label: 'Wave Frequency' },
        waveAmplitude: { value: 2.5, min: 0.1, max: 5, step: 0.1, label: 'Wave Amplitude' },
        waveSpeed: { value: 1.5, min: 0.1, max: 5, step: 0.1, label: 'Wave Speed' },
        wavePeaking: { value: 1, min: 0.1, max: 5, step: 0.1, label: 'Wave Peaking' }, // 1 = Sine, >1 = Sharper, <1 = Rounder

        showLines: { value: true, label: 'Show Lines' },
        lineColor: { value: '#ffffff', label: 'Line Color' },
        lineOpacity: { value: 0.5, min: 0, max: 1, step: 0.05, label: 'Max Line Opacity' },
        lineFadeOffset: { value: 0.2, min: -1, max: 1, step: 0.1, label: 'Line Fade Offset' }, // Controls at what height lines appear
        lineFadeSharpness: { value: 1, min: 0.1, max: 5, step: 0.1, label: 'Line Fade Sharpness' }, // Controls how quickly they fade in
    });

    // Grid parameters
    const rows = 50;
    const cols = 50;
    const count = rows * cols;

    const dummy = useMemo(() => new THREE.Object3D(), []);
    const baseColor = useMemo(() => new THREE.Color(), []);

    // Initialize particles and line geometry
    const { particles, lineIndices, linePositions, lineColors } = useMemo(() => {
        const tempParticles = [];
        const tempLinePositions = new Float32Array(count * 3);
        const tempLineColors = new Float32Array(count * 3);
        const tempLineIndices = [];

        // Create particles and initial positions
        for (let i = 0; i < rows; i++) {
            for (let j = 0; j < cols; j++) {
                const x = (i - rows / 2) * separation;
                const z = (j - cols / 2) * separation;
                tempParticles.push({ x, z, y: 0, id: i * cols + j });

                // Set initial line positions
                const idx = i * cols + j;
                tempLinePositions[idx * 3] = x;
                tempLinePositions[idx * 3 + 1] = 0;
                tempLinePositions[idx * 3 + 2] = z;

                // Initialize colors
                tempLineColors[idx * 3] = 1;
                tempLineColors[idx * 3 + 1] = 1;
                tempLineColors[idx * 3 + 2] = 1;

                // Create grid connections (indices)
                if (j < cols - 1) {
                    tempLineIndices.push(idx, idx + 1);
                }
                if (i < rows - 1) {
                    tempLineIndices.push(idx, idx + cols);
                }
            }
        }
        return {
            particles: tempParticles,
            lineIndices: tempLineIndices,
            linePositions: tempLinePositions,
            lineColors: tempLineColors
        };
    }, [separation]);

    useFrame((state) => {
        const time = state.clock.getElapsedTime();

        const positions = linesRef.current ? linesRef.current.geometry.attributes.position.array : null;
        const colors = linesRef.current ? linesRef.current.geometry.attributes.color.array : null;

        baseColor.set(lineColor);

        particles.forEach((particle, i) => {
            const { x, z } = particle;

            // Wave equation
            const distance = Math.sqrt(x * x + z * z);

            // Base sine wave
            let rawWave = Math.sin(distance * waveFrequency - time * waveSpeed);

            // Apply peaking
            // Preserve sign, apply power to magnitude
            const sign = Math.sign(rawWave);
            const magnitude = Math.pow(Math.abs(rawWave), wavePeaking);
            const y = sign * magnitude * waveAmplitude;

            // Update Instance
            dummy.position.set(x, y, z);
            // Scale also affected by peaking for consistency
            const scale = (sign * magnitude + 1.5) * particleSize;
            dummy.scale.set(scale, scale, scale);
            dummy.updateMatrix();
            meshRef.current.setMatrixAt(i, dummy.matrix);

            // Update Line Position and Color
            if (positions && colors) {
                positions[i * 3] = x;
                positions[i * 3 + 1] = y;
                positions[i * 3 + 2] = z;

                // Calculate opacity based on height
                // Normalize y to [-1, 1] roughly (based on amplitude)
                const normalizedY = y / waveAmplitude; // -1 to 1

                // Shift by offset: if offset is 0, fading starts at 0.
                // If offset is -0.5, fading starts lower.
                // If offset is 0.5, fading starts higher.
                let opacityFactor = (normalizedY - lineFadeOffset + 1) / 2; // Map to 0-1 range roughly

                // Clamp
                opacityFactor = Math.max(0, Math.min(1, opacityFactor));

                // Apply sharpness (power curve)
                opacityFactor = Math.pow(opacityFactor, lineFadeSharpness);

                colors[i * 3] = baseColor.r * opacityFactor * lineOpacity;
                colors[i * 3 + 1] = baseColor.g * opacityFactor * lineOpacity;
                colors[i * 3 + 2] = baseColor.b * opacityFactor * lineOpacity;
            }
        });

        meshRef.current.instanceMatrix.needsUpdate = true;
        if (linesRef.current) {
            linesRef.current.geometry.attributes.position.needsUpdate = true;
            linesRef.current.geometry.attributes.color.needsUpdate = true;
        }
    });

    return (
        <>
            <instancedMesh ref={meshRef} args={[null, null, count]}>
                <sphereGeometry args={[1, 16, 16]} />
                <meshBasicMaterial color={particleColor} />
            </instancedMesh>

            {showLines && (
                <lineSegments ref={linesRef}>
                    <bufferGeometry>
                        <bufferAttribute
                            attach="attributes-position"
                            count={linePositions.length / 3}
                            array={linePositions}
                            itemSize={3}
                        />
                        <bufferAttribute
                            attach="attributes-color"
                            count={lineColors.length / 3}
                            array={lineColors}
                            itemSize={3}
                        />
                        <bufferAttribute
                            attach="index"
                            count={lineIndices.length}
                            array={new Uint16Array(lineIndices)}
                            itemSize={1}
                        />
                    </bufferGeometry>
                    <lineBasicMaterial
                        vertexColors={true}
                        transparent={true}
                        depthWrite={false}
                        blending={THREE.AdditiveBlending}
                    />
                </lineSegments>
            )}
        </>
    );
};

export default ParticleWave;
