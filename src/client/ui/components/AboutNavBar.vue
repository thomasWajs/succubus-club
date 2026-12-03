<template>
    <div class="about-nav-bar">
        <div class="about-nav-content">
            <RouterLink
                :to="{ name: ROUTES.AboutWhatIsThis }"
                class="nav-heading"
                active-class="active"
            >
                {{ t('about.nav.whatIsIt') }}
            </RouterLink>
            <RouterLink
                :to="{ name: ROUTES.AboutRequirements }"
                class="nav-heading"
                active-class="active"
            >
                {{ t('about.nav.requirements') }}
            </RouterLink>
            <RouterLink
                :to="{ name: ROUTES.AboutContribute }"
                class="nav-heading"
                active-class="active"
            >
                {{ t('about.nav.contribute') }}
            </RouterLink>
            <RouterLink
                :to="{ name: ROUTES.AboutCopyright }"
                class="nav-heading"
                active-class="active"
            >
                {{ t('about.nav.copyright') }}
            </RouterLink>
        </div>
    </div>
</template>

<script setup lang="ts">
import { ROUTES } from '@/client/ui/router.ts'
import { t } from '@/client/i18n/index.ts'
</script>

<style lang="scss">
.about-nav-bar {
    position: fixed;
    top: $topbar-height;
    left: 0;
    right: 0;
    height: $about-navbar-height;
    z-index: 800;
    background: black;
}

.about-nav-content {
    @include flex-center;
    gap: 3rem;
    padding: 0 2rem;
    width: 100%;
    height: 100%;
}

.nav-heading {
    text-decoration: none;
    color: $ghost-white;
    font-size: 1.2rem;
    font-weight: 600;
    cursor: pointer;
    transition: color 0.2s ease;

    &:hover {
        filter: brightness(125%);
    }
}

@media (max-width: 768px) {
    .about-nav-bar {
        position: fixed;
    }

    .about-nav-content {
        gap: 1rem;
        padding: 0;
    }

    .nav-heading {
        font-size: 1rem;
    }
}

@media (max-width: 400px) {
    .about-nav-content {
        gap: 0.75rem;
    }

    .nav-heading {
        font-size: 0.9rem;
    }
}
</style>
