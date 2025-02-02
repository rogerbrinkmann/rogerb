
// Scene setup
const scene = new THREE.Scene();

// Camera setup
const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);


// Renderer setup
const renderer = new THREE.WebGLRenderer();
renderer.shadowMap.enabled = true;
renderer.setSize(window.innerWidth, window.innerHeight);
document.body.appendChild(renderer.domElement);

// Create a cube
const geometry = new THREE.BoxGeometry();
const material = new THREE.MeshStandardMaterial({ color: "lightblue" });
const cube1 = new THREE.Mesh(geometry, material);
cube1.castShadow = true;
cube1.receiveShadow = true;
scene.add(cube1);

// Create a cube
const cube2 = new THREE.Mesh(geometry, material);
cube2.position.x = 1;
cube2.position.y = 1.5;
cube2.castShadow = true;
cube2.receiveShadow = true;
scene.add(cube2);


// Create Ground Plane
const planeGeometry = new THREE.PlaneGeometry(5, 5);
const planeMaterial = new THREE.MeshStandardMaterial({ color: 0x808080 });
const plane = new THREE.Mesh(planeGeometry, planeMaterial);
plane.rotation.x = - Math.PI / 2;
plane.position.y = -1;
plane.receiveShadow = true;
scene.add(plane);


// Lighting setup
// Ambient light (soft, global light)
const ambientLight = new THREE.AmbientLight(0x404040, 1);  // soft white light
scene.add(ambientLight);

// Directional light (simulating sunlight)
const directionalLight = new THREE.DirectionalLight(0xffffff, 1);  // white light
directionalLight.position.set(5, 5, 5);  // Light position
directionalLight.shadow.mapSize.width = 1024;
directionalLight.shadow.mapSize.height = 1024;
directionalLight.shadow.camera.near = 0.5;
directionalLight.shadow.camera.far = 50;
directionalLight.shadow.camera.left = -5;
directionalLight.shadow.camera.right = 5;
directionalLight.shadow.camera.top = 5;
directionalLight.shadow.camera.bottom = -5;
directionalLight.castShadow = true;  // Enable shadows
scene.add(directionalLight);

// Position the camera
camera.position.z = 5;

// Controls
const controls = new THREE.OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;

// Animation loop
const clock = new THREE.Clock();
function animate() {
    requestAnimationFrame(animate);
    const delta = clock.getDelta();
    
    // Rotate the cube
    cube1.rotation.x += 0.01;
    cube1.rotation.y += 0.01;
    cube2.rotation.x -= 0.01;
    cube2.rotation.y += 0.01;
    
    controls.update();
    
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