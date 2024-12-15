// Scene setup
const scene = new THREE.Scene();
        
// Camera setup
const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);

// Renderer setup
const renderer = new THREE.WebGLRenderer();
renderer.setSize(window.innerWidth, window.innerHeight);
document.body.appendChild(renderer.domElement);

// Create a cube
const geometry = new THREE.BoxGeometry();
const material = new THREE.MeshStandardMaterial({ color: 0x00cccc });
const cube = new THREE.Mesh(geometry, material);
scene.add(cube);

// Lighting setup
// Ambient light (soft, global light)
const ambientLight = new THREE.AmbientLight(0x404040, 1);  // soft white light
scene.add(ambientLight);

// Directional light (simulating sunlight)
const directionalLight = new THREE.DirectionalLight(0xffffff, 1);  // white light
directionalLight.position.set(5, 5, 5);  // Light position
scene.add(directionalLight);

// Position the camera
camera.position.z = 5;

// Animation loop
function animate() {
    requestAnimationFrame(animate);
    
    // Rotate the cube
    cube.rotation.x += 0.01;
    cube.rotation.y += 0.01;
    
    // Render the scene
    renderer.render(scene, camera);
}

// Start animation
animate();

// Handle resizing of the window
window.addEventListener('resize', () => {
    renderer.setSize(window.innerWidth, window.innerHeight);
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
});