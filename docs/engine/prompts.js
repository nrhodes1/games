const PROMPTS = `Santa stuck in a chimney
Grandma arm wrestling
Turkey running away
Snowman at the beach
Cat in a Christmas tree
Santa getting a parking ticket
Dinosaur opening a present
Ugly Christmas sweater
Penguin directing traffic
Gingerbread man at the dentist
Goose chasing a mailman
Shark in a bathtub
Octopus wrapping presents
Santa on a skateboard
Mrs. Claus robbing a bank
Llama in an elevator
Dog driving a car
Asleep in the mashed potatoes
Astronaut ordering pizza
Snowball fight in a library
Vampire at the beach
Horse on a video call
Grandpa breakdancing
Elf in a vending machine
Moose on a trampoline
Squirrel stealing the star off the tree
Giraffe in a tiny car
Getting socks for Christmas
Crocodile getting a haircut
Christmas dinner on fire
Ghost scared of a vacuum
Mermaid ice skating
Alien at Christmas dinner
Hide and seek with an elephant
Frog proposing
Santa on a diet
Reindeer at the airport
Dad putting up the lights
Bear in a hammock
Pigeon stealing a sandwich
Baby driving a tractor
Pirate at the gym
Cow jumping on a bed
Santa at the pool
Monkey doing the dishes
Yeti doing yoga
Fish walking a dog
Wizard doing laundry
Chicken on a motorcycle
Elves on strike`.split('\n');

const ODD = `A nose on holiday
Lamp that is afraid of the dark
Sofa eating the remote
Moon with a toothache
Grandad's moustache running away
Cactus getting a hug
Very tall sandwich
Fish answering the phone
Two feet having an argument
Toaster falling in love
Snail in a hurry
Potato on a throne
Goose running a bank
Sleepwalking wardrobe
Octopus playing the drums
Worm in a cowboy hat
Haunted spaghetti
Dentist for sharks
Egg on a skateboard
Pigeon with big muscles
Opera singer in a bathtub
Burglar stealing a bath
Horse at a job interview
Clock running late`.split('\n');
const XMAS = /santa|claus|christmas|snow|elf|elves|present|gingerbread|reindeer|turkey|tree|mashed|lights|yeti/i;
const PLAIN = [...PROMPTS.filter((p) => !XMAS.test(p)), ...ODD];
export const promptsFor = (xmas) => (xmas ? PROMPTS : PLAIN);
