##########
# Path
##########

RESOURCES_DIR = "./resources"
ASSETS_DIR = "../public/assets"
LOCAL_CARD_IMAGE_DIR = ASSETS_DIR + "/cards/en-EN"

PRECON_FILE_NAME = "preconDecks.json"
SETS_AND_PRECONS_FILE_NAME = "setsAndPrecons.json"
TWD_DECKS_FILE_NAME = "twdDecks.json"

# Precon sets kept whatever their deck size ( 2 players special lists )
PRECON_SPECIAL_SET_KEYS = {"2P"}
PRECON_MIN_LIBRARY_SIZE = 60
PRECON_MAX_LIBRARY_SIZE = 90
PRECON_MIN_CRYPT_SIZE = 12

INPUT_CARDBASE_LIB_PATH = RESOURCES_DIR + '/cardbase_lib.json'
INPUT_CARDBASE_CRYPT_PATH = RESOURCES_DIR + '/cardbase_crypt.json'
TWD_DECKS_PATH = RESOURCES_DIR + '/' + TWD_DECKS_FILE_NAME
INPUT_CARDS_DIR = ASSETS_DIR + '/cards/en-EN'

OUTPUT_CARDBASE_PATH = ASSETS_DIR + '/cardbase.json'
OUTPUT_ATLAS_DIR = ASSETS_DIR + '/atlas'
OUTPUT_DISCIPLINE_SPRITE_PATH = ASSETS_DIR + '/disciplines.svg'

LOCAL_DISCIPLINE_IMAGE_DIR = RESOURCES_DIR + "/disciplines"

SETS_AND_PRECONS_PATH = ASSETS_DIR + '/' + SETS_AND_PRECONS_FILE_NAME

##########
# Url
##########

DOWNLOAD_BASE_URL = "https://raw.githubusercontent.com/smeea/vdb/master"
DOWNLOAD_CARDS_IMAGE_URL = DOWNLOAD_BASE_URL + "/frontend/public/images/cards/en-EN"
DOWNLOAD_DISCIPLINE_IMAGE_URL = DOWNLOAD_BASE_URL + "/frontend/public/images/disciplines"
# Tree of the card image directory only : the recursive tree of the whole repo is
# too large for the GitHub API, which answers with an HTTP 500.
CARDS_IMAGE_API_URL = "https://api.github.com/repos/smeea/vdb/git/trees/master:frontend/public/images/cards/en-EN"
CARD_IMAGE_EXTENSION = ".avif"


def cards_image_download_url(vdb_folder):
    """Raw url of the card images of a VDB folder ( en-EN, fr-FR... )"""
    return DOWNLOAD_BASE_URL + "/frontend/public/images/cards/" + vdb_folder


def cards_image_api_url(vdb_folder):
    return "https://api.github.com/repos/smeea/vdb/git/trees/master:frontend/public/images/cards/" + vdb_folder


##########
# Languages
##########

# The languages of the cards besides English. `vdb` is the VDB folder of the language, `folder`
# the local folder of its images ( the same as the client's CARD_IMAGE_FOLDERS ). The language
# code is the one of the interface ( src/client/i18n/languages.ts ), it names the files :
# cardbase.<code>.json and atlas/<code>/. A language is added here once its cards are wanted.
# `excluded_images` are the images VDB has wrong ( showing another card ) : they are neither
# downloaded nor used, the card stays in English until VDB fixes it.
CARD_LANGUAGES = {
    "fr": {"vdb": "fr-FR", "folder": "fr-FR"},
    "es": {"vdb": "es-ES", "folder": "es-ES"},
    # The VDB folder is named pt-PT but holds Brazilian Portuguese
    "pt-BR": {
        "vdb": "pt-PT",
        "folder": "pt-BR",
        # harass is a copy of ambush, brunhildeg3 is the art of the advanced Brunhilde
        "excluded_images": {"harass", "brunhildeg3"},
    },
}

OUTPUT_LANGUAGE_CARDBASE_PATH = ASSETS_DIR + "/cardbase.{language}.json"
OUTPUT_LANGUAGE_ATLAS_DIR = OUTPUT_ATLAS_DIR + "/{language}"


def language_cardbase_files(language):
    """VDB files holding the name and text of the cards translated in a language"""
    vdb = CARD_LANGUAGES[language]["vdb"]
    return [
        {"source": f"frontend/public/data/cardbase_{kind}.{vdb}.json", "target": f"cardbase_{kind}.{vdb}.json"}
        for kind in ("crypt", "lib")
    ]


def language_images_dir(language):
    return ASSETS_DIR + "/cards/" + CARD_LANGUAGES[language]["folder"]


def language_excluded_images(language):
    """Names ( without extension ) of the images of a language that must not be used"""
    return CARD_LANGUAGES[language].get("excluded_images", set())


DISCIPLINE_IMAGE_API_URL = \
    "https://api.github.com/repos/smeea/vdb/contents/frontend/public/images/disciplines?ref=master"

# Files to download with their source paths and target filenames
FILES_TO_DOWNLOAD = [
    {
        "source": "frontend/public/data/precon_decks.json",
        "target": PRECON_FILE_NAME
    },
    {
        "source": "frontend/public/data/cardbase_crypt.json",
        "target": "cardbase_crypt.json"
    },
    {
        "source": "frontend/public/data/cardbase_lib.json",
        "target": "cardbase_lib.json"
    },
    {
        "source": "frontend/src/assets/data/setsAndPrecons.json",
        "target": SETS_AND_PRECONS_FILE_NAME
    },
    {
        "source": "update/twd_decks.json",
        "target": TWD_DECKS_FILE_NAME
    }
]

##########
# Atlas
##########

NB_ATLAS_FILE = 3
# Nb cards in the Atlas. Use a square number to optimize space in the atlas
FREQUENT_CARDS_ATLAS_SIZE = 14 ** 2
# Max nb cards per "recent" atlas. Capped to a 14x14 grid (5012x7000px) so every
# atlas texture stays under the GPU MAX_TEXTURE_SIZE limit (8192px on many GPUs).
RECENT_CARDS_ATLAS_SIZE = 14 ** 2
TWD_DATE_CUTOFF = '2016-01-01'
RECENT_CARDS_DATE_CUTOFF = '2020-01-01'

CARD_HEIGHT = 500
CARD_WIDTH = 358
IMAGE_MODE = 'RGB'
# The atlases re-encode already lossy cards : 70 keeps their total size close to the
# former webp atlases.
ATLAS_QUALITY = 70

##########
# Cardbase
##########

CRYPT_KEYS = [
    'adv',
    'capacity',
    'clan',
    'disciplines',
    'group',
    'id',
    'imageName',
    'name',
    'rulings',
    'sect',
    'text',
    'title',
]

LIB_KEYS = [
    'blood',
    'clan',
    'discipline',
    'id',
    'imageName',
    'name',
    'pool',
    'requirement',
    'rulings',
    'text',
    'type',
]

##########
# Disciplines
##########

# 3-letter discipline code by icon filename ( the lowercased discipline name,
# which is how the SVGs are named ). Mirrors the client's DisciplineCode in
# src/shared/const/model.ts. Used to build the sprite symbol ids : the lowercase
# code for the inferior icon, the uppercase code for the superior one ( pot / POT ).
DISCIPLINE_CODE_BY_NAME = {
    "abombwe": "abo",
    "animalism": "ani",
    "auspex": "aus",
    "bloodsorcery": "tha",
    "celerity": "cel",
    "chimerstry": "chi",
    "daimoinon": "dai",
    "dementation": "dem",
    "dominate": "dom",
    "fortitude": "for",
    "melpominee": "mel",
    "mytherceria": "myt",
    "necromancy": "nec",
    "obeah": "obe",
    "obfuscate": "obf",
    "oblivion": "obl",
    "obtenebration": "obt",
    "potence": "pot",
    "presence": "pre",
    "protean": "pro",
    "quietus": "qui",
    "sanguinus": "san",
    "serpentis": "ser",
    "spiritus": "spi",
    "temporis": "tem",
    "thanatosis": "thn",
    "valeren": "val",
    "vicissitude": "vic",
    "visceratika": "vis",
}
