<?php
/**
 * Settings > Magazine Reader.
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

class Polo_Reader_Settings {

	const OPTION = 'polo_reader_settings';

	private static $defaults = array(
		'supabase_url'  => '',
		'supabase_key'  => '',
		'base'          => 'magazine',
		'cache_minutes' => 10,
		'shelf_title'   => 'The Magazine',
	);

	public static function init() {
		add_action( 'admin_menu', array( __CLASS__, 'menu' ) );
		add_action( 'admin_init', array( __CLASS__, 'register' ) );
		add_action( 'update_option_' . self::OPTION, array( __CLASS__, 'after_save' ), 10, 2 );
		add_action( 'admin_post_polo_reader_flush', array( __CLASS__, 'handle_flush' ) );
	}

	public static function get( $key ) {
		$all = wp_parse_args( (array) get_option( self::OPTION, array() ), self::$defaults );
		return isset( $all[ $key ] ) ? $all[ $key ] : null;
	}

	public static function menu() {
		add_options_page(
			__( 'Magazine Reader', 'polo-reader' ),
			__( 'Magazine Reader', 'polo-reader' ),
			'manage_options',
			'polo-reader',
			array( __CLASS__, 'page' )
		);
	}

	public static function register() {
		register_setting(
			'polo_reader',
			self::OPTION,
			array(
				'type'              => 'array',
				'sanitize_callback' => array( __CLASS__, 'sanitize' ),
				'default'           => self::$defaults,
			)
		);
	}

	public static function sanitize( $input ) {
		$input = (array) $input;
		$base  = sanitize_title( isset( $input['base'] ) ? $input['base'] : 'magazine' );
		return array(
			'supabase_url'  => esc_url_raw( trim( isset( $input['supabase_url'] ) ? $input['supabase_url'] : '' ) ),
			'supabase_key'  => sanitize_text_field( isset( $input['supabase_key'] ) ? $input['supabase_key'] : '' ),
			'base'          => $base ? $base : 'magazine',
			'cache_minutes' => max( 1, min( 1440, (int) ( isset( $input['cache_minutes'] ) ? $input['cache_minutes'] : 10 ) ) ),
			'shelf_title'   => sanitize_text_field( isset( $input['shelf_title'] ) ? $input['shelf_title'] : '' ),
		);
	}

	public static function after_save( $old, $new ) {
		Polo_Reader_Data::flush_cache();
		if ( ( isset( $old['base'] ) ? $old['base'] : '' ) !== ( isset( $new['base'] ) ? $new['base'] : '' ) ) {
			Polo_Reader_Routes::add_rules();
			flush_rewrite_rules();
		}
	}

	public static function handle_flush() {
		if ( ! current_user_can( 'manage_options' ) ) {
			wp_die( esc_html__( 'Not allowed.', 'polo-reader' ) );
		}
		check_admin_referer( 'polo_reader_flush' );
		Polo_Reader_Data::flush_cache();
		wp_safe_redirect( add_query_arg( array( 'page' => 'polo-reader', 'flushed' => '1' ), admin_url( 'options-general.php' ) ) );
		exit;
	}

	public static function page() {
		if ( ! current_user_can( 'manage_options' ) ) {
			return;
		}
		$base   = self::get( 'base' );
		$issues = Polo_Reader_Data::issues();
		?>
		<div class="wrap">
			<h1><?php esc_html_e( 'Magazine Reader', 'polo-reader' ); ?></h1>
			<?php if ( isset( $_GET['flushed'] ) ) : // phpcs:ignore WordPress.Security.NonceVerification ?>
				<div class="notice notice-success"><p><?php esc_html_e( 'Cache cleared: the website shows the latest issues now.', 'polo-reader' ); ?></p></div>
			<?php endif; ?>
			<p>
				<?php esc_html_e( 'Issues are uploaded in the admin dashboard (Kiosk export & website reader > Website reader). They appear here automatically.', 'polo-reader' ); ?>
			</p>
			<form method="post" action="options.php">
				<?php settings_fields( 'polo_reader' ); ?>
				<table class="form-table" role="presentation">
					<tr>
						<th scope="row"><label for="pr-url"><?php esc_html_e( 'Supabase URL', 'polo-reader' ); ?></label></th>
						<td><input id="pr-url" class="regular-text" type="url" name="<?php echo esc_attr( self::OPTION ); ?>[supabase_url]" value="<?php echo esc_attr( self::get( 'supabase_url' ) ); ?>" placeholder="https://xxxx.supabase.co"></td>
					</tr>
					<tr>
						<th scope="row"><label for="pr-key"><?php esc_html_e( 'Supabase public (anon) key', 'polo-reader' ); ?></label></th>
						<td><input id="pr-key" class="large-text code" type="text" name="<?php echo esc_attr( self::OPTION ); ?>[supabase_key]" value="<?php echo esc_attr( self::get( 'supabase_key' ) ); ?>">
						<p class="description"><?php esc_html_e( 'The public key only (the same one the admin dashboard uses). Never the service-role key.', 'polo-reader' ); ?></p></td>
					</tr>
					<tr>
						<th scope="row"><label for="pr-base"><?php esc_html_e( 'Address', 'polo-reader' ); ?></label></th>
						<td><code><?php echo esc_html( home_url( '/' ) ); ?></code><input id="pr-base" type="text" name="<?php echo esc_attr( self::OPTION ); ?>[base]" value="<?php echo esc_attr( $base ); ?>"><code>/</code></td>
					</tr>
					<tr>
						<th scope="row"><label for="pr-title"><?php esc_html_e( 'Title of the magazine page', 'polo-reader' ); ?></label></th>
						<td><input id="pr-title" class="regular-text" type="text" name="<?php echo esc_attr( self::OPTION ); ?>[shelf_title]" value="<?php echo esc_attr( self::get( 'shelf_title' ) ); ?>"></td>
					</tr>
					<tr>
						<th scope="row"><label for="pr-cache"><?php esc_html_e( 'Cache (minutes)', 'polo-reader' ); ?></label></th>
						<td><input id="pr-cache" type="number" min="1" max="1440" name="<?php echo esc_attr( self::OPTION ); ?>[cache_minutes]" value="<?php echo esc_attr( self::get( 'cache_minutes' ) ); ?>">
						<p class="description"><?php esc_html_e( 'A newly published issue appears on the website within this time, or at once with "Clear cache".', 'polo-reader' ); ?></p></td>
					</tr>
				</table>
				<?php submit_button(); ?>
			</form>
			<form method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>">
				<input type="hidden" name="action" value="polo_reader_flush">
				<?php wp_nonce_field( 'polo_reader_flush' ); ?>
				<?php submit_button( __( 'Clear cache', 'polo-reader' ), 'secondary', 'submit', false ); ?>
			</form>
			<h2><?php esc_html_e( 'Published issues', 'polo-reader' ); ?></h2>
			<?php if ( ! self::get( 'supabase_url' ) ) : ?>
				<p><?php esc_html_e( 'Enter the Supabase URL and key above first.', 'polo-reader' ); ?></p>
			<?php elseif ( ! $issues ) : ?>
				<p><?php esc_html_e( 'None found yet (or the connection failed).', 'polo-reader' ); ?></p>
			<?php else : ?>
				<ul>
					<?php foreach ( $issues as $issue ) : ?>
						<li><a href="<?php echo esc_url( Polo_Reader_Routes::issue_url( $issue['slug'] ) ); ?>" target="_blank" rel="noopener"><?php echo esc_html( $issue['title'] ); ?></a></li>
					<?php endforeach; ?>
				</ul>
			<?php endif; ?>
			<h2><?php esc_html_e( 'Where it shows', 'polo-reader' ); ?></h2>
			<ul>
				<li><?php echo wp_kses_post( sprintf( /* translators: %s: URL */ __( 'All issues: <a href="%1$s" target="_blank" rel="noopener">%1$s</a>', 'polo-reader' ), esc_url( home_url( '/' . $base . '/' ) ) ) ); ?></li>
				<li><?php esc_html_e( 'Shortcodes for any page: [polo_magazine] (newest issue open in the reader, other issues below; add width="full" to fill the window), [polo_magazines] (all issues as covers) and [polo_latest_issue] (cover of the newest issue).', 'polo-reader' ); ?></li>
			</ul>
		</div>
		<?php
	}
}
