import { useCallback } from 'react';
import * as THREE from 'three';
import { ThreeCanvas } from './ThreeCanvas';

interface Face {
    id: number;
    color: string;
    vertices: number[];
}

interface Quaternion {
    x: number;
    y: number;
    z: number;
    w: number;
}

interface PolyhedraRendererProps {
    shape: 'cube' | 'tetrahedron' | 'octahedron';
    faces: Face[];
    currentOrientation: Quaternion;
    targetOrientation: Quaternion;
    width?: number;
    height?: number;
}

// Vertex definitions for each shape
const CUBE_VERTICES = [
    [-1, 1, 1], // 0: front-top-left
    [1, 1, 1], // 1: front-top-right
    [-1, -1, 1], // 2: front-bottom-left
    [1, -1, 1], // 3: front-bottom-right
    [-1, 1, -1], // 4: back-top-left
    [1, 1, -1], // 5: back-top-right
    [-1, -1, -1], // 6: back-bottom-left
    [1, -1, -1], // 7: back-bottom-right
];

const TETRAHEDRON_VERTICES = [
    [0, 1, 0], // 0: top
    [-1, -0.5, 1], // 1: front-left
    [1, -0.5, 1], // 2: front-right
    [0, -0.5, -1], // 3: back
];

const OCTAHEDRON_VERTICES = [
    [0, 1, 0], // 0: top
    [1, 0, 0], // 1: right
    [0, 0, 1], // 2: front
    [-1, 0, 0], // 3: left
    [0, 0, -1], // 4: back
    [0, -1, 0], // 5: bottom
];

function createPolyhedronMesh(
    shape: 'cube' | 'tetrahedron' | 'octahedron',
    faces: Face[],
    vertices: number[][]
): THREE.Group {
    const group = new THREE.Group();

    // Create geometry based on shape type
    if (shape === 'cube') {
        // Create each face of the cube
        const faceDefinitions = [
            {
                indices: [0, 1, 3, 2],
                normal: [0, 0, 1],
            }, // front
            {
                indices: [5, 4, 6, 7],
                normal: [0, 0, -1],
            }, // back
            {
                indices: [4, 0, 2, 6],
                normal: [-1, 0, 0],
            }, // left
            {
                indices: [1, 5, 7, 3],
                normal: [1, 0, 0],
            }, // right
            {
                indices: [4, 5, 1, 0],
                normal: [0, 1, 0],
            }, // top
            {
                indices: [2, 3, 7, 6],
                normal: [0, -1, 0],
            }, // bottom
        ];

        faceDefinitions.forEach((def, i) => {
            const faceColor = faces[i]?.color || '#888888';
            const geometry = new THREE.BufferGeometry();

            const positions = def.indices.flatMap((vi) => vertices[vi]);
            geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
            geometry.setIndex([0, 1, 2, 0, 2, 3]);
            geometry.computeVertexNormals();

            const material = new THREE.MeshLambertMaterial({
                color: faceColor,
                side: THREE.DoubleSide,
            });
            const mesh = new THREE.Mesh(geometry, material);
            group.add(mesh);

            // Add edge lines
            const edges = new THREE.EdgesGeometry(geometry);
            const lineMaterial = new THREE.LineBasicMaterial({ color: 0x000000 });
            const wireframe = new THREE.LineSegments(edges, lineMaterial);
            group.add(wireframe);
        });
    } else if (shape === 'tetrahedron') {
        const faceIndices = [
            [0, 1, 2], // front
            [0, 2, 3], // right
            [0, 3, 1], // left
            [1, 3, 2], // bottom
        ];

        faceIndices.forEach((indices, i) => {
            const faceColor = faces[i]?.color || '#888888';
            const geometry = new THREE.BufferGeometry();

            const positions = indices.flatMap((vi) => vertices[vi]);
            geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
            geometry.computeVertexNormals();

            const material = new THREE.MeshLambertMaterial({
                color: faceColor,
                side: THREE.DoubleSide,
            });
            const mesh = new THREE.Mesh(geometry, material);
            group.add(mesh);

            const edges = new THREE.EdgesGeometry(geometry);
            const lineMaterial = new THREE.LineBasicMaterial({ color: 0x000000 });
            const wireframe = new THREE.LineSegments(edges, lineMaterial);
            group.add(wireframe);
        });
    } else if (shape === 'octahedron') {
        const faceIndices = [
            [0, 2, 1], // top-front-right
            [0, 3, 2], // top-front-left
            [0, 4, 3], // top-back-left
            [0, 1, 4], // top-back-right
            [5, 1, 2], // bottom-front-right
            [5, 2, 3], // bottom-front-left
            [5, 3, 4], // bottom-back-left
            [5, 4, 1], // bottom-back-right
        ];

        faceIndices.forEach((indices, i) => {
            const faceColor = faces[i]?.color || '#888888';
            const geometry = new THREE.BufferGeometry();

            const positions = indices.flatMap((vi) => vertices[vi]);
            geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
            geometry.computeVertexNormals();

            const material = new THREE.MeshLambertMaterial({
                color: faceColor,
                side: THREE.DoubleSide,
            });
            const mesh = new THREE.Mesh(geometry, material);
            group.add(mesh);

            const edges = new THREE.EdgesGeometry(geometry);
            const lineMaterial = new THREE.LineBasicMaterial({ color: 0x000000 });
            const wireframe = new THREE.LineSegments(edges, lineMaterial);
            group.add(wireframe);
        });
    }

    return group;
}

function getVertices(shape: 'cube' | 'tetrahedron' | 'octahedron'): number[][] {
    switch (shape) {
        case 'cube':
            return CUBE_VERTICES;
        case 'tetrahedron':
            return TETRAHEDRON_VERTICES;
        case 'octahedron':
            return OCTAHEDRON_VERTICES;
    }
}

export function PolyhedraRenderer({
    shape,
    faces,
    currentOrientation,
    targetOrientation,
    width = 300,
    height = 250,
}: PolyhedraRendererProps) {
    const handleSetup = useCallback(
        (scene: THREE.Scene) => {
            const vertices = getVertices(shape);

            // Create current state polyhedron (left side)
            const currentMesh = createPolyhedronMesh(shape, faces, vertices);
            currentMesh.position.x = -2;
            currentMesh.quaternion.set(
                currentOrientation.x,
                currentOrientation.y,
                currentOrientation.z,
                currentOrientation.w
            );
            scene.add(currentMesh);

            // Create target state polyhedron (right side)
            const targetMesh = createPolyhedronMesh(shape, faces, vertices);
            targetMesh.position.x = 2;
            targetMesh.quaternion.set(
                targetOrientation.x,
                targetOrientation.y,
                targetOrientation.z,
                targetOrientation.w
            );
            scene.add(targetMesh);

            // Add labels using sprites
            const createLabel = (text: string, position: THREE.Vector3) => {
                const canvas = document.createElement('canvas');
                const ctx = canvas.getContext('2d');
                if (!ctx) return;

                canvas.width = 128;
                canvas.height = 32;
                ctx.fillStyle = '#ffffff';
                ctx.font = '24px sans-serif';
                ctx.textAlign = 'center';
                ctx.fillText(text, 64, 24);

                const texture = new THREE.CanvasTexture(canvas);
                const material = new THREE.SpriteMaterial({ map: texture });
                const sprite = new THREE.Sprite(material);
                sprite.position.copy(position);
                sprite.scale.set(2, 0.5, 1);
                scene.add(sprite);
            };

            createLabel('Current', new THREE.Vector3(-2, 2, 0));
            createLabel('Target', new THREE.Vector3(2, 2, 0));

            // Add axes helper
            const axesHelper = new THREE.AxesHelper(0.5);
            axesHelper.position.set(-4, -2, 0);
            scene.add(axesHelper);
        },
        [shape, faces, currentOrientation, targetOrientation]
    );

    return (
        <div className="polyhedra-renderer">
            <ThreeCanvas
                onSetup={handleSetup}
                width={width}
                height={height}
                cameraPosition={{ x: 0, y: 2, z: 8 }}
            />
            <div className="polyhedra-info">
                <span>Shape: {shape}</span>
                <span className="axis-legend">
                    <span style={{ color: '#ff0000' }}>X</span>
                    <span style={{ color: '#00ff00' }}>Y</span>
                    <span style={{ color: '#0000ff' }}>Z</span>
                </span>
            </div>
        </div>
    );
}
