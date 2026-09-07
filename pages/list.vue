<script setup>
import { ref, watch, onMounted } from 'vue'

useSeoMeta({
    title: "Grocery List - Jesse's Leafy Feasts",
    description: 'A celebration of fresh flavors, nourishing greens, and plant-based magic. Dive into seasonal recipes, kitchen tales, and leafy goodness served with love.',
})

const groceries = ref([
    { name: 'Romaine lettuce', checked: false },
    { name: 'Cherry tomatoes', checked: false },
    { name: 'Mozzarella cheese', checked: false },
    { name: 'Balsamic vinegar', checked: false },
    { name: 'Olive oil', checked: false },
])

const newItem = ref('')

const loadGroceries = () => {
    const storedGroceries = localStorage.getItem('groceries')
    if (storedGroceries) {
        groceries.value = JSON.parse(storedGroceries)
    }
}

const saveGroceries = () => {
    localStorage.setItem('groceries', JSON.stringify(groceries.value))
}

const addItem = () => {
    const trimmed = newItem.value.trim()
    if (trimmed) {
        groceries.value.push({ name: trimmed, checked: false })
        newItem.value = ''
        saveGroceries()
    }
}

const removeItem = (index) => {
    groceries.value.splice(index, 1)
    saveGroceries()
}

onMounted(() => {
    loadGroceries()
})

watch(groceries, saveGroceries, { deep: true })
</script>


<template>
    <div class="flex flex-col items-center px-1 py-6 sm:py-10">
        <div class="sk-panel sk-taped w-full max-w-3xl sm:p-10">
            <div class="mb-6 text-center">
                <span class="sk-tape mb-3 inline-block">shopping scribbles</span>
                <h1 class="sk-display text-5xl">
                    <span class="sk-underline">Grocery List</span>
                </h1>
            </div>

            <!-- Add item input -->
            <div class="mb-7 flex flex-col items-stretch gap-2 sm:flex-row">
                <input v-model="newItem" @keydown.enter.prevent="addItem" type="text" placeholder="Add a new item"
                    class="sk-input" />
                <button @click="addItem" class="sk-btn sk-btn-primary sm:shrink-0">
                    Add
                </button>
            </div>

            <hr class="sk-divider mb-6" />

            <!-- Grocery list -->
            <ul v-if="groceries.length" class="text-left">
                <li v-for="(item, index) in groceries" :key="index" class="sk-grocery-row">
                    <div class="flex items-center gap-3">
                        <input type="checkbox" v-model="item.checked" :id="`item-${index}`" class="sk-check" />
                        <label :for="`item-${index}`" class="sk-script text-xl"
                            :class="{ 'sk-grocery-done': item.checked }">
                            {{ item.name }}
                        </label>
                    </div>
                    <button @click="removeItem(index)" class="sk-btn sk-btn-sm sk-btn-danger">
                        Delete
                    </button>
                </li>
            </ul>

            <div v-else class="sk-empty">
                List is empty &mdash; add something tasty.
            </div>
        </div>
    </div>
</template>

<style scoped>
.sk-grocery-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
    padding: 0.5rem 0;
    border-bottom: 1px solid var(--sk-ink-faint);
}

.sk-grocery-row:last-child {
    border-bottom: 0;
}

.sk-grocery-done {
    color: var(--sk-ink-faint);
    text-decoration: line-through;
    text-decoration-thickness: 2px;
    text-decoration-color: var(--sk-berry);
}
</style>
