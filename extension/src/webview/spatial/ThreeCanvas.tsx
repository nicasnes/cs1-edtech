import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

interface ThreeCanvasProps {
    onSetup?: (scene: THREE.Scene, camera: THREE.PerspectiveCamera, renderer: THREE.WebGLRenderer) => void;
    onAnimate?: (scene: THREE.Scene, camera: THREE.PerspectiveCamera) => void;
    width?: number;
    height?: number;
    enableControls?: boolean;
    cameraPosition?: { x: number; y: number; z: number };
}

export function ThreeCanvas({
    onSetup,
    onAnimate,
    width = 300,
    height = 250,
    enableControls = true,
    cameraPosition = { x: 5, y: 5, z: 5 },
}: ThreeCanvasProps) {
    const containerRef = useRef<HTMLDivElement>(null);
    const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
    const sceneRef = useRef<THREE.Scene | null>(null);
    const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
    const controlsRef = useRef<OrbitControls | null>(null);
    const frameIdRef = useRef<number>(0);

    useEffect(() => {
        if (!containerRef.current) return;

        // Scene
        const scene = new THREE.Scene();
        scene.background = new THREE.Color(0x1e1e1e);
        sceneRef.current = scene;

        // Camera
        const camera = new THREE.PerspectiveCamera(50, width / height, 0.1, 1000);
        camera.position.set(cameraPosition.x, cameraPosition.y, cameraPosition.z);
        camera.lookAt(0, 0, 0);
        cameraRef.current = camera;

        // Renderer
        const renderer = new THREE.WebGLRenderer({ antialias: true });
        renderer.setSize(width, height);
        renderer.setPixelRatio(window.devicePixelRatio);
        containerRef.current.appendChild(renderer.domElement);
        rendererRef.current = renderer;

        // Lighting
        const ambientLight = new THREE.AmbientLight(0xffffff, 0.6);
        scene.add(ambientLight);

        const directionalLight = new THREE.DirectionalLight(0xffffff, 0.8);
        directionalLight.position.set(5, 10, 7);
        scene.add(directionalLight);

        // Controls
        if (enableControls) {
            const controls = new OrbitControls(camera, renderer.domElement);
            controls.enableDamping = true;
            controls.dampingFactor = 0.05;
            controlsRef.current = controls;
        }

        // Call setup callback
        if (onSetup) {
            onSetup(scene, camera, renderer);
        }

        // Animation loop
        const animate = () => {
            frameIdRef.current = requestAnimationFrame(animate);

            if (controlsRef.current) {
                controlsRef.current.update();
            }

            if (onAnimate && sceneRef.current && cameraRef.current) {
                onAnimate(sceneRef.current, cameraRef.current);
            }

            if (rendererRef.current && sceneRef.current && cameraRef.current) {
                rendererRef.current.render(sceneRef.current, cameraRef.current);
            }
        };

        animate();

        // Cleanup
        return () => {
            cancelAnimationFrame(frameIdRef.current);
            if (controlsRef.current) {
                controlsRef.current.dispose();
            }
            if (rendererRef.current) {
                rendererRef.current.dispose();
                containerRef.current?.removeChild(rendererRef.current.domElement);
            }
            // Dispose of scene objects
            scene.traverse((object) => {
                if (object instanceof THREE.Mesh) {
                    object.geometry.dispose();
                    if (Array.isArray(object.material)) {
                        object.material.forEach(m => m.dispose());
                    } else {
                        object.material.dispose();
                    }
                }
            });
        };
    }, [width, height, enableControls, cameraPosition.x, cameraPosition.y, cameraPosition.z]);

    // Re-run setup when onSetup changes
    useEffect(() => {
        if (onSetup && sceneRef.current && cameraRef.current && rendererRef.current) {
            // Clear existing objects except lights
            const toRemove: THREE.Object3D[] = [];
            sceneRef.current.traverse((obj) => {
                if (!(obj instanceof THREE.Light) && obj !== sceneRef.current) {
                    toRemove.push(obj);
                }
            });
            toRemove.forEach((obj) => {
                if (obj.parent === sceneRef.current) {
                    sceneRef.current?.remove(obj);
                }
            });
            onSetup(sceneRef.current, cameraRef.current, rendererRef.current);
        }
    }, [onSetup]);

    return <div ref={containerRef} className="three-canvas" />;
}
