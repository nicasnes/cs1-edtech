import { useCallback } from 'react';
import * as THREE from 'three';
import { ThreeCanvas } from './ThreeCanvas';

interface GridCell {
    type: 'empty' | 'obstacle' | 'start' | 'goal';
    position: { x: number; y: number; z: number };
}

interface GridState {
    position: { x: number; y: number; z: number };
    facing: 'NORTH' | 'SOUTH' | 'EAST' | 'WEST';
}

interface GridRendererProps {
    grid: GridCell[][][];
    start: GridState;
    goal: { x: number; y: number; z: number };
    currentPosition?: GridState;
    path?: { x: number; y: number; z: number }[];
    width?: number;
    height?: number;
}

const CELL_SIZE = 1;
const CELL_GAP = 0.1;

// Direction vectors for where the player is looking
const FACING_DIRECTION: Record<string, { x: number; y: number; z: number }> = {
    NORTH: { x: 0, y: 0, z: -1 },
    SOUTH: { x: 0, y: 0, z: 1 },
    EAST: { x: 1, y: 0, z: 0 },
    WEST: { x: -1, y: 0, z: 0 },
};

export function GridRenderer({
    grid,
    start,
    goal,
    currentPosition,
    path,
    width = 300,
    height = 250,
}: GridRendererProps) {
    const gridSizeX = grid.length;
    const gridSizeY = grid[0]?.length ?? 0;
    const gridSizeZ = grid[0]?.[0]?.length ?? 0;

    const handleSetup = useCallback(
        (scene: THREE.Scene) => {
            const offsetX = ((gridSizeX - 1) * (CELL_SIZE + CELL_GAP)) / 2;
            const offsetY = ((gridSizeY - 1) * (CELL_SIZE + CELL_GAP)) / 2;
            const offsetZ = ((gridSizeZ - 1) * (CELL_SIZE + CELL_GAP)) / 2;

            // Create cell materials
            const emptyMaterial = new THREE.MeshLambertMaterial({
                color: 0x3a3a3a,
                transparent: true,
                opacity: 0.2,
            });
            const obstacleMaterial = new THREE.MeshLambertMaterial({ color: 0xe74c3c });
            const startMaterial = new THREE.MeshLambertMaterial({ color: 0x2ecc71 });
            const goalMaterial = new THREE.MeshLambertMaterial({ color: 0xf1c40f });
            const pathMaterial = new THREE.MeshLambertMaterial({
                color: 0x3498db,
                transparent: true,
                opacity: 0.5,
            });

            // Cell geometry
            const cellGeometry = new THREE.BoxGeometry(CELL_SIZE * 0.9, CELL_SIZE * 0.9, CELL_SIZE * 0.9);

            // Create path positions set for quick lookup
            const pathSet = new Set<string>();
            if (path) {
                path.forEach((p) => pathSet.add(`${p.x},${p.y},${p.z}`));
            }

            // Render grid cells
            for (let x = 0; x < gridSizeX; x++) {
                for (let y = 0; y < gridSizeY; y++) {
                    for (let z = 0; z < gridSizeZ; z++) {
                        const cell = grid[x][y][z];
                        const posKey = `${x},${y},${z}`;
                        const isOnPath = pathSet.has(posKey);

                        let material: THREE.Material;
                        switch (cell.type) {
                            case 'obstacle':
                                material = obstacleMaterial;
                                break;
                            case 'start':
                                material = startMaterial;
                                break;
                            case 'goal':
                                material = goalMaterial;
                                break;
                            default:
                                material = isOnPath ? pathMaterial : emptyMaterial;
                        }

                        // Show empty cells as subtle wireframes
                        if (cell.type === 'empty' && !isOnPath) {
                            const wireGeometry = new THREE.BoxGeometry(
                                CELL_SIZE * 0.9,
                                CELL_SIZE * 0.9,
                                CELL_SIZE * 0.9
                            );
                            const wireframe = new THREE.LineSegments(
                                new THREE.EdgesGeometry(wireGeometry),
                                new THREE.LineBasicMaterial({
                                    color: 0x555555,
                                    transparent: true,
                                    opacity: 0.3
                                })
                            );
                            wireframe.position.set(
                                x * (CELL_SIZE + CELL_GAP) - offsetX,
                                y * (CELL_SIZE + CELL_GAP) - offsetY,
                                z * (CELL_SIZE + CELL_GAP) - offsetZ
                            );
                            scene.add(wireframe);
                            continue;
                        }

                        const mesh = new THREE.Mesh(cellGeometry, material);
                        mesh.position.set(
                            x * (CELL_SIZE + CELL_GAP) - offsetX,
                            y * (CELL_SIZE + CELL_GAP) - offsetY,
                            z * (CELL_SIZE + CELL_GAP) - offsetZ
                        );
                        scene.add(mesh);
                    }
                }
            }

            // Render player/current position
            const playerPos = currentPosition || start;
            const playerGeometry = new THREE.ConeGeometry(0.3, 0.6, 8);
            const playerMaterial = new THREE.MeshLambertMaterial({ color: 0x9b59b6 });
            const player = new THREE.Mesh(playerGeometry, playerMaterial);

            // Position and rotate player
            player.position.set(
                playerPos.position.x * (CELL_SIZE + CELL_GAP) - offsetX,
                playerPos.position.y * (CELL_SIZE + CELL_GAP) - offsetY + 0.3,
                playerPos.position.z * (CELL_SIZE + CELL_GAP) - offsetZ
            );

            // Point cone in facing direction using lookAt
            const dir = FACING_DIRECTION[playerPos.facing];
            const targetPos = new THREE.Vector3(
                player.position.x + dir.x,
                player.position.y,
                player.position.z + dir.z
            );
            player.lookAt(targetPos);
            // Cone points up by default, so rotate to point forward
            player.rotateX(Math.PI / 2);
            scene.add(player);

            // Add axes helper for orientation reference
            const axesHelper = new THREE.AxesHelper(1);
            axesHelper.position.set(-offsetX - 1, -offsetY - 1, -offsetZ - 1);
            scene.add(axesHelper);

            // Add grid floor for reference
            const gridHelper = new THREE.GridHelper(
                Math.max(gridSizeX, gridSizeZ) * (CELL_SIZE + CELL_GAP),
                Math.max(gridSizeX, gridSizeZ),
                0x444444,
                0x333333
            );
            gridHelper.position.y = -offsetY - CELL_SIZE;
            scene.add(gridHelper);
        },
        [grid, gridSizeX, gridSizeY, gridSizeZ, start, currentPosition, path]
    );

    return (
        <div className="grid-renderer">
            <ThreeCanvas
                onSetup={handleSetup}
                width={width}
                height={height}
                cameraPosition={{ x: gridSizeX * 1.5, y: gridSizeY * 2, z: gridSizeZ * 1.5 }}
            />
            <div className="grid-legend">
                <span className="legend-item">
                    <span className="legend-color" style={{ backgroundColor: '#2ecc71' }} /> Start
                </span>
                <span className="legend-item">
                    <span className="legend-color" style={{ backgroundColor: '#f1c40f' }} /> Goal
                </span>
                <span className="legend-item">
                    <span className="legend-color" style={{ backgroundColor: '#e74c3c' }} /> Obstacle
                </span>
                <span className="legend-item">
                    <span className="legend-color" style={{ backgroundColor: '#9b59b6' }} /> Player
                </span>
            </div>
        </div>
    );
}
