<?php
defined('ABSPATH') || exit;

add_action('after_setup_theme', function () { add_theme_support('editor-styles'); add_theme_support('post-thumbnails'); add_editor_style('style.css'); });
add_action('wp_enqueue_scripts', function () {
    if(is_file(get_theme_file_path('assets/map-leaflet.css'))) wp_enqueue_style('ab-location',get_theme_file_uri('assets/map-leaflet.css'),[],wp_get_theme()->get('Version'));
    wp_enqueue_style('alphabeta-recipe', get_stylesheet_uri(), [], wp_get_theme()->get('Version'));
    wp_enqueue_script('alphabeta-recipe', get_theme_file_uri('interactions.js'), [], wp_get_theme()->get('Version'), true);
    $file=get_theme_file_path('translations.json');
    if(is_file($file)) wp_add_inline_script('alphabeta-recipe','window.abWorkshopEnglish='.wp_json_encode(json_decode(file_get_contents($file),true),JSON_HEX_TAG|JSON_HEX_AMP|JSON_HEX_QUOT).';','before');
});

function ab_import_pages() {
    require_once get_template_directory().'/import-content.php';
    return alphabeta_install_pages(get_stylesheet(), false);
}
add_action('admin_menu',function(){
    $screen = add_management_page('AlphaBeta pages','AlphaBeta pages','manage_options','alphabeta-pages',function(){
        if (!current_user_can('manage_options')) wp_die('Administrator access required.');
        echo '<div class="wrap"><h1>AlphaBeta pages</h1>';
        if ($_SERVER['REQUEST_METHOD']==='POST') {
            $done=ab_import_pages();
            echo '<p>'.esc_html(is_wp_error($done)?$done->get_error_message():'Pages and media are installed.').'</p>';
        }
        if (!get_option('ab_seed_'.get_stylesheet())) {
            echo '<p>Create pages and media and set the imported Home page as the site front page.</p><form method="post">';
            wp_nonce_field('ab_import_pages');submit_button('Install site pages');echo '</form>';
        }
        echo '</div>';
    });
    add_action('load-'.$screen,function(){
        if ($_SERVER['REQUEST_METHOD']==='POST') check_admin_referer('ab_import_pages');
    });
});

function ab_consent_block($attrs=[]) {
    return '<aside class="ab-consent" aria-label="Preferenze cookie" hidden><p>'.esc_html($attrs['intro'] ?? 'Puoi salvare le preferenze su questo dispositivo.').'</p><button>Rifiuta</button> <button>Accetta</button></aside>';
}

function ab_request_block($attrs=[]) {
    $settings = json_decode(file_get_contents(get_theme_file_path('request.json')), true);
    $url = esc_url($settings['endpoint'] ?? '', ['http','https']);
    if (!$url && !empty($settings['worksheet'])) {
        return '<form class="ab-request" data-worksheet><p>'.esc_html($attrs['intro'] ?? 'Prepara una scheda sul tuo dispositivo da portare in officina.').'</p><label>Veicolo <input name="vehicle" maxlength="160" required></label><label>Servizio <input name="service" maxlength="120" required></label><label>Descrizione <textarea name="description" maxlength="4096" required></textarea></label><button type="submit" disabled>Salva la scheda</button><p role="status">È necessario JavaScript per salvare.</p></form>';
    }
    if (!$url) return '<p>Invio non disponibile. Per concordare un intervento occorre contattare l’officina.</p>';
    return '<form class="ab-request" data-endpoint="'.$url.'"><p>'.esc_html($attrs['intro'] ?? 'Modulo di prova. Usa solo dati di esempio.').'</p><label>Nome <input name="name" maxlength="160" required></label><label>Telefono <input type="tel" name="phone" required></label><label>Email <input type="email" name="email"></label><label>Servizio <input name="service" maxlength="120"></label><label>Descrizione <textarea name="description" maxlength="4096" required></textarea></label><label><input type="checkbox" required name="consent"> Autorizzo la registrazione dei dati di esempio.</label><button type="submit" disabled>Invia al registro di prova</button><p role="status">È necessario JavaScript per inviare.</p></form>';
}
// Preserve older imported pages when a previously installed theme is upgraded.
add_shortcode('alphabeta_request','ab_request_block');
add_shortcode('alphabeta_consent','ab_consent_block');
add_action('init',function(){
    foreach(['request','consent'] as $type)register_block_type('alphabeta/'.$type,[
        'api_version'=>3,'attributes'=>['intro'=>['type'=>'string']],'render_callback'=>'ab_'.$type.'_block'
    ]);
});

add_action('enqueue_block_editor_assets',function(){
    wp_enqueue_script('ab-layout-controls',get_theme_file_uri('layouts.js'),['wp-hooks','wp-element','wp-block-editor','wp-components','wp-server-side-render'],wp_get_theme()->get('Version'),true);
    $layouts=json_decode(file_get_contents(get_theme_file_path('layouts.json')),true);
    $control_file=get_theme_file_path('design-controls.json');
    $controls=is_file($control_file)?json_decode(file_get_contents($control_file),true):[];
    wp_add_inline_script('ab-layout-controls','window.abDesignControls='.wp_json_encode($controls).';window.abSectionLayouts='.wp_json_encode($layouts).';window.abLocationAvailable='.wp_json_encode(is_file(get_theme_file_path('assets/map-location.js'))).';','before');
});
function ab_service_icons() {
    static $icons;
    if (!isset($icons)) {
        $file=get_theme_file_path('service-icons.json');
        $icons=is_file($file) ? json_decode(file_get_contents($file),true) : [];
    }
    return $icons;
}
function ab_service_recommendation($id,$slug) {
    foreach ([get_the_title($id),$slug] as $source) {
        $words=' '.preg_replace('/[^\p{L}\p{N}]+/u',' ',strtolower($source)).' ';
        $best=''; $length=0;
        foreach (ab_service_icons() as $key=>$icon) foreach ($icon['terms'] as $term) {
            if (strpos($words,' '.$term.' ')!==false && strlen($term)>$length) {
                $best=$key; $length=strlen($term);
            }
        }
        if ($best!=='') return $best;
    }
    return 'wrench';
}
function ab_service_slug($id) {
    $key=(string)get_post_meta($id,'_ab_seed',true);
    $prefix=get_stylesheet().':service-';
    return strpos($key,$prefix)===0 ? substr($key,strlen($prefix)) : '';
}
add_action('add_meta_boxes_page',function($post){
    if (!ab_service_slug($post->ID) || !ab_service_icons()) return;
    add_meta_box('ab-service-illustration','Service illustration',function($post){
        $icons=ab_service_icons();
        $recommended=ab_service_recommendation($post->ID,ab_service_slug($post->ID));
        wp_nonce_field('ab_service_icon_'.$post->ID,'ab_icon_nonce');
        echo '<label for="ab-service-icon">Automotive icon</label><select id="ab-service-icon" name="ab_service_icon">';
        echo '<option value="">'.esc_html('Automatic · '.$icons[$recommended]['label']).'</option>';
        $chosen=get_post_meta($post->ID,'_ab_service_icon',true);
        foreach ($icons as $key=>$icon) printf('<option value="%s"%s>%s</option>',esc_attr($key),selected($chosen,$key,false),esc_html($icon['label']));
        echo '</select>';
    },'page','side');
});
add_action('save_post_page',function($id){
    if (!isset($_POST['ab_icon_nonce'],$_POST['ab_service_icon']) || !is_string($_POST['ab_icon_nonce']) || !is_string($_POST['ab_service_icon'])) return;
    if (!wp_verify_nonce(wp_unslash($_POST['ab_icon_nonce']),'ab_service_icon_'.$id) || !current_user_can('edit_post',$id) || wp_is_post_autosave($id) || wp_is_post_revision($id) || !ab_service_slug($id)) return;
    $icon=wp_unslash($_POST['ab_service_icon']);
    if ($icon==='') delete_post_meta($id,'_ab_service_icon');
    elseif (isset(ab_service_icons()[$icon])) update_post_meta($id,'_ab_service_icon',$icon);
});
add_filter('post_class',function($classes,$custom,$id){
    $key=(string)get_post_meta($id,'_ab_seed',true);
    $prefix=get_stylesheet().':service-';
    if(strpos($key,$prefix)===0) {
        $slug=substr($key,strlen($prefix));
        $classes[]='ab-service-'.sanitize_html_class($slug);
        $icons=ab_service_icons();
        if ($icons) {
            $key=get_post_meta($id,'_ab_service_icon',true);
            $classes[]='ab-glyph-'.(isset($icons[$key]) ? $key : ab_service_recommendation($id,$slug));
        }
    }
    return $classes;
},10,3);

add_action('init',function(){
    if(!is_file(get_theme_file_path('assets/map-location.js'))) return;
    $attributes=[];
    foreach (['lat'=>'','lng'=>'','zoom'=>'6','radius'=>'0','provider'=>'atlas','label'=>'Sede'] as $key=>$default) $attributes[$key]=['type'=>'string','default'=>$default];
    register_block_type('alphabeta/location',['api_version'=>3,'attributes'=>$attributes,'render_callback'=>function($a){
        if (!is_numeric($a['lat']) || !is_numeric($a['lng']) || abs((float)$a['lat'])>85 || abs((float)$a['lng'])>180) return '<p>Coordinate da confermare.</p>';
        $lat=(float)$a['lat']; $lng=(float)$a['lng'];
        $zoom=max(2,min(18,(int)$a['zoom'])); $radius=max(0,min(500,(float)$a['radius']));
        $provider=$a['provider']==='osm'?'osm':'atlas';
        wp_enqueue_style('ab-location',get_theme_file_uri('assets/map-leaflet.css'),[],wp_get_theme()->get('Version'));
        wp_enqueue_script('ab-location',get_theme_file_uri('assets/map-leaflet.js'),[],wp_get_theme()->get('Version'),true);
        return sprintf('<div data-ab-location data-label="%s" data-lat="%s" data-lng="%s" data-zoom="%d" data-radius="%s" data-provider="%s" data-module="%s" data-atlas="%s" aria-label="Mappa della sede" style="height:clamp(260px,38vw,420px);background:#dce7ed"></div><p><a href="%s">Indicazioni stradali</a></p>',
          esc_attr($a['label']),esc_attr($lat),esc_attr($lng),$zoom,esc_attr($radius),esc_attr($provider),esc_url(get_theme_file_uri('assets/map-location.js')),esc_url(get_theme_file_uri('assets/map-countries.json')),esc_url('https://www.openstreetmap.org/directions?route=;'.$lat.','.$lng));
    }]);
});

add_filter('document_title_parts',function($parts){
    if(!is_singular('page') || !get_post_meta(get_queried_object_id(),'_ab_seed',true))return $parts;
    $saved=get_option('ab_title_'.get_stylesheet());
    if(!$saved){
        $seed=json_decode(file_get_contents(get_theme_file_path('seed.json')),true);
        if(empty($seed['BusinessName'])) return $parts;
        $saved=['business'=>$seed['BusinessName'],'original'=>get_option('blogname')];
        add_option('ab_title_'.get_stylesheet(),$saved);
    }
    $business=$saved['original']===get_option('blogname')?$saved['business']:get_bloginfo('name');
    if(is_front_page()){ $parts['title']=$business;unset($parts['tagline']); }
    else $parts['site']=$business;
    return $parts;
});
add_action('wp_head', function(){
    if(!is_singular('page'))return;
    $post=get_queried_object();
    if(!$post || !get_post_meta($post->ID,'_ab_seed',true))return;
    $description=wp_trim_words(wp_strip_all_tags($post->post_excerpt ?: strip_shortcodes($post->post_content)),42,'…');
    $title=wp_get_document_title();$url=get_permalink($post);
    printf('<meta name="description" content="%s"><meta property="og:title" content="%s"><meta property="og:description" content="%s"><meta property="og:type" content="website"><meta property="og:url" content="%s">',esc_attr($description),esc_attr($title),esc_attr($description),esc_url($url));
    if(!is_preview())echo '<script type="application/ld+json">'.wp_json_encode(['@context'=>'https://schema.org','@type'=>'WebPage','name'=>$title,'url'=>$url],JSON_HEX_TAG|JSON_HEX_AMP).'</script>';
});

// Resolve theme-file links on installations that predate the seeded footer part.
add_filter('render_block_data',function($block){
    if(($block['blockName']??'')!=='core/navigation-link' || !preg_match('/^__AB_URL_([a-z0-9-]+)__$/D',$block['attrs']['url']??'',$m))return $block;
    $ids=get_posts(['post_type'=>'page','post_status'=>'publish','meta_key'=>'_ab_seed','meta_value'=>get_stylesheet().':'.$m[1],'fields'=>'ids','numberposts'=>1]);
    if($ids)$block['attrs']['url']=get_permalink($ids[0]);
    return $block;
});

// An owner preview must include the imported service drafts that the owner can edit.
function ab_preview_service_pages($query) {
    $parents = array_values(array_filter(array_map('intval', (array)($query['post_parent__in'] ?? []))));
    if (count($parents)!==1 || !current_user_can('edit_post',$parents[0]) || get_post_meta($parents[0],'_ab_seed',true)!==get_stylesheet().':services') return $query;
    $query['post_status']=['publish','draft'];
    if (!current_user_can('edit_others_pages')) $query['author']=get_current_user_id();
    return $query;
}
add_filter('query_loop_block_query_vars',function($query) {
    if (!is_preview() || !is_user_logged_in() || !current_user_can('edit_post',get_queried_object_id())) return $query;
    return ab_preview_service_pages($query);
});
add_filter('rest_page_query',function($query,$request) {
    if ($request->get_param('context')!=='edit' || !is_user_logged_in()) return $query;
    return ab_preview_service_pages($query);
},10,2);

add_filter('render_block_core/query',function($html,$block){
    if (($block['attrs']['className']??'')!=='ab-service-query') return $html;
    $tags=new WP_HTML_Tag_Processor($html);
    $destination='';
    while($tags->next_tag()){
        if($tags->get_tag()==='LI'){
            $destination='';
            if(!preg_match('/(?:^| )post-(\d+)(?: |$)/',(string)$tags->get_attribute('class'),$id)) continue;
            $symbol=get_post_meta($id[1],'_ab_symbol',true);
            if($symbol) $tags->set_attribute('data-symbol',sanitize_key($symbol));
            $target=(int)get_post_meta($id[1],'_ab_destination',true);
            if($target && get_post_status($target)==='publish') $destination=get_permalink($target);
        } elseif($destination && $tags->get_tag()==='A') $tags->set_attribute('href',$destination);
    }
    return $tags->get_updated_html();
},10,2);

// A replaced theme can retain an owner-edited footer template part.
add_filter('render_block_core/template-part',function($html,$block){
    if (($block['attrs']['slug']??'') !== 'footer' || strpos($html,'licenses/workshop-photography.txt')!==false || !is_file(get_theme_file_path('licenses/workshop-photography.txt'))) return $html;
    return $html.'<p class="ab-photo-credit"><a href="'.esc_url(get_theme_file_uri('licenses/workshop-photography.txt')).'">Crediti fotografici</a></p>';
},10,2);
